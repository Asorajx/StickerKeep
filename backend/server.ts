import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { detectType } from '../shared/format.ts';
import { parsePackName, type PackInfo } from '../shared/pack.ts';
import { detectFormat } from './lib.ts';
import type { createLogin } from './login.ts';
import { getSet, type Api } from './publish.ts';
import { createPublisher } from './publishing.ts';
import { serveFile, type Site } from './site.ts';
import { TelegramError, stickerFormat, type createDownload, type Sticker, type StickerSet } from './telegram.ts';

const PREVIEW_BYTES = 1_000_000;
const CACHE_MS = 60_000;

/* Opening dozens of connections to Telegram at once times some out on a small server. */
const FETCHES = 6;
const TRIES = 3;
const PAUSE_MS = 500;

/* The most requests in a minute. One import reads up to 121 times. */
const READS = 600;
const CHANGES = 10;
const LOG_INS = 60;

/* An animated (TGS) sticker cannot be drawn by the page, so its still thumbnail is shown. */
const previewId = (sticker: Sticker) => (sticker.is_animated ? sticker.thumbnail?.file_id : sticker.file_id);

/* Counts each account's requests, starting again every minute. */
function createLimit(most: number) {
  const counts = new Map<number, number>();
  let since = Date.now();

  return (who: number) => {
    if (Date.now() - since >= 60_000) {
      counts.clear();
      since = Date.now();
    }

    const count = (counts.get(who) ?? 0) + 1;
    counts.set(who, count);
    return count <= most;
  };
}

/* Lets only a few jobs run at once, while the rest wait their turn. */
function createQueue(most: number) {
  const waiting: (() => void)[] = [];
  let running = 0;

  return async <T>(job: () => Promise<T>) => {
    while (running >= most) {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }

    running++;

    try {
      return await job();
    } finally {
      running--;
      waiting.shift()?.();
    }
  };
}

/* Only for reading, as asking twice changes nothing. Retries when there was no reply, not after a refusal. */
async function retry<T>(job: () => Promise<T>) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await job();
    } catch (error) {
      if (attempt === TRIES || error instanceof TelegramError) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS * attempt));
    }
  }
}

export function createPackServer(api: Api, download: ReturnType<typeof createDownload>, owner = 0, login?: ReturnType<typeof createLogin>, web?: Site) {
  const limits = { reads: createLimit(READS), changes: createLimit(CHANGES), logIns: createLimit(LOG_INS) };
  const busy = 'Too many requests. Wait a minute.';
  const queue = createQueue(FETCHES);
  const cache = new Map<string, { at: number; set: Promise<StickerSet | null> }>();
  const publisher = createPublisher(api, owner, (name) => cache.delete(name), login);
  const changes = new Map([['/api/publish', publisher.publish], ['/api/update', publisher.update], ['/api/delete', publisher.remove]]);

  /* Every preview needs its pack, so one reply is shared for a short time. */
  function readSet(name: string) {
    let entry = cache.get(name);

    if (!entry || Date.now() - entry.at > CACHE_MS) {
      /* Old replies are dropped, so the list does not keep growing. */
      for (const [other, { at }] of cache) {
        if (Date.now() - at > CACHE_MS) {
          cache.delete(other);
        }
      }

      entry = { at: Date.now(), set: getSet(api, name) };
      entry.set.catch(() => cache.delete(name));
      cache.set(name, entry);
    }

    return entry.set;
  }

  function reply(response: ServerResponse, status: number, type: string, body: string | Uint8Array, cache = 'no-store') {
    response.writeHead(status, {
      'Cache-Control': cache,
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    response.end(body);
  }

  const json = (response: ServerResponse, status: number, data: unknown) => reply(response, status, 'application/json', JSON.stringify(data));
  const fail = (response: ServerResponse, status: number, error: string) => json(response, status, { error });

  async function handle(request: IncomingMessage, response: ServerResponse) {
    /* Only this app's own pages may use the server, not other websites open in the browser. */
    const site = request.headers['sec-fetch-site'];
    /* Telegram sends the browser back here, so this one request comes from another website. */
    const returning = request.method === 'GET' && request.url?.split('?')[0] === '/api/callback';

    if (request.headers.host !== (web?.host ?? `127.0.0.1:${request.socket.localPort}`)) {
      return fail(response, 403, 'Not allowed.');
    }

    /* The website's own files are open to everyone, including by a link on another website. */
    if (web && !request.url?.startsWith('/api/')) {
      return serveFile(web.files, request, response);
    }

    if (!returning && site && site !== 'same-origin' && site !== 'none') {
      return fail(response, 403, 'Not allowed.');
    }

    if (login) {
      if (returning) {
        /* shortcut: counted for everyone together, as no one has logged in yet, so a flood stops new log ins for a minute; count per address if that happens. */
        return limits.logIns(0) ? login.finish(request, response) : fail(response, 429, busy);
      }

      if (request.method === 'GET' && request.url === '/api/login') {
        return login.start(response);
      }

      if (request.method === 'GET' && request.url === '/api/me') {
        return json(response, 200, { signedIn: Boolean(login.user(request)) });
      }

      if (request.method === 'POST' && request.url === '/api/logout') {
        return site === 'same-origin' ? login.logOut(response) : fail(response, 403, 'Not allowed.');
      }

    }

    /* Everything else works with your bot, so it needs someone who may use it. Without log in, that is the owner. */
    const user = login ? login.user(request) : owner;

    if (login && !user) {
      return fail(response, 401, 'Log in with Telegram first.');
    }

    if (login && !(request.method === 'POST' ? limits.changes : limits.reads)(user)) {
      return fail(response, 429, busy);
    }

    /* These change things, so the browser must say the request came from this app's own page. */
    const change = request.method === 'POST' && changes.get(request.url ?? '');

    if (change) {
      return site === 'same-origin' && request.headers['content-type'] === 'application/json' ? change(request, response, user) : fail(response, 403, 'Not allowed.');
    }

    if (request.method !== 'GET') {
      return fail(response, 405, 'Not allowed.');
    }

    const [, name = '', position] = /^\/api\/packs\/([^/?]+)(?:\/(\d{1,3})(?:\?[\w-]+)?)?$/.exec(request.url ?? '') ?? [];

    if (parsePackName(name) !== name) {
      return fail(response, 404, 'Not found.');
    }

    try {
      const set = await readSet(name);

      if (!set) {
        return fail(response, 404, 'Pack not found.');
      }

      if (position === undefined) {
        const info: PackInfo = {
          name: set.name,
          title: set.title,
          own: owner ? await publisher.own(set.name, user) : false,
          stickers: set.stickers.map((sticker) => ({
            id: sticker.file_unique_id,
            format: stickerFormat(sticker),
            emoji: sticker.emoji ?? '',
            preview: !previewId(sticker) ? null : sticker.is_video ? 'video' : 'image',
          })),
        };

        return json(response, 200, info);
      }

      const sticker = set.stickers[Number(position)];
      const fileId = sticker && previewId(sticker);

      if (!fileId) {
        return fail(response, 404, 'Not found.');
      }

      const bytes = await queue(async () => {
        const file = await retry(() => api<{ file_path: string; file_size?: number }>('getFile', { file_id: fileId }));

        return (file.file_size ?? 0) > PREVIEW_BYTES ? null : retry(() => download(file.file_path, PREVIEW_BYTES));
      });

      if (!bytes) {
        return fail(response, 502, 'This preview is too large.');
      }

      const type = detectType(bytes) ?? (detectFormat(bytes) === 'video' ? 'video/webm' : null);

      if (!type || type === 'image/gif') {
        return fail(response, 502, 'This preview is not a supported type.');
      }

      /* A short browser cache stops one preview being fetched from Telegram twice. */
      reply(response, 200, type, bytes, 'private, max-age=300');
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Request failed.');
      fail(response, 502, 'Telegram could not be reached. Try again.');
    }
  }

  /* A mistake in one request must not stop the server for everyone. */
  return createServer((request, response) =>
    void handle(request, response).catch((error) => {
      console.error(error instanceof Error ? error.message : 'Request failed.');
      response.headersSent ? response.end() : fail(response, 500, 'Something went wrong.');
    }),
  );
}
