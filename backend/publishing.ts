import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { TELEGRAM_STILL, TELEGRAM_VIDEO } from '../shared/limits.ts';
import { MAX_STICKERS, MAX_TITLE, parseEmojis, parsePackName } from '../shared/pack.ts';
import { detectFormat, linkName } from './lib.ts';
import type { createLogin } from './login.ts';
import { getSet, publishPack, updatePack, type Api, type Item } from './publish.ts';
import { TelegramError, stickerFormat, type StickerSet } from './telegram.ts';

/* Enough for 120 converted files at their largest, sent as text. */
const BODY_BYTES = 85_000_000;

/* A pack link without the bot's name, split before a person's mark. */
const MARKED = /^(.+)_([0-9a-f]{6})$/;

/* A problem with what was asked, with a message that is safe to show on the page. */
class Refused extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}


/* =========================
   Reading the Request
   ========================= */

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;

    if (size > BODY_BYTES) {
      throw new Refused('This pack is too large to send.', 413);
    }

    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString()) as { link?: unknown; name?: unknown; title?: unknown; stickers?: unknown };
  } catch {
    throw new Refused('The request could not be read.');
  }
}

/* Turns what the page sent into stickers to publish. A pack's sticker is looked up again, so no file id comes from the page. */
async function readItems(api: Api, stickers: unknown, have = new Set<string>()) {
  if (!Array.isArray(stickers) || !stickers.length || stickers.length > MAX_STICKERS) {
    throw new Refused(`A pack needs 1 to ${MAX_STICKERS} stickers.`);
  }

  const sets = new Map<string, StickerSet | null>();
  const seen = new Set<string>();
  const items: Item[] = [];

  for (const sticker of stickers) {
    const emoji = Array.isArray(sticker?.emoji) ? sticker.emoji.join('') : '';

    if (!parseEmojis(emoji).length) {
      throw new Refused('Give every sticker an emoji.');
    }

    let item: Item;
    let id: string;

    if (typeof sticker.file === 'string') {
      const bytes = new Uint8Array(Buffer.from(sticker.file, 'base64'));

      const kind = detectFormat(bytes);

      if ((kind !== 'video' && kind !== 'static') || bytes.length > (kind === 'video' ? TELEGRAM_VIDEO : TELEGRAM_STILL).bytes) {
        throw new Refused('One of your files is not a sticker.');
      }

      item = { format: kind, emoji: parseEmojis(emoji), bytes };
      id = createHash('sha256').update(bytes).digest('hex');
    } else {
      const name = typeof sticker.pack === 'string' ? parsePackName(sticker.pack) : null;

      if (!name) {
        throw new Refused('The request could not be read.');
      }

      if (!sets.has(name)) {
        sets.set(name, await getSet(api, name));
      }

      const found = sets.get(name)?.stickers.find((other) => other.file_unique_id === sticker.id);

      if (!found) {
        throw new Refused('A sticker is no longer in its pack. Import that pack again.');
      }

      item = { format: stickerFormat(found), emoji: parseEmojis(emoji), fileId: found.file_id, kept: have.has(found.file_unique_id) ? found.file_unique_id : undefined };
      id = found.file_unique_id;
    }

    if (seen.has(id)) {
      throw new Refused('The same sticker is in the pack twice.');
    }

    seen.add(id);
    items.push(item);
  }

  return items;
}


/* =========================
   Publishing
   ========================= */

/* A new pack takes the first name that is free, so it never adds to an older pack. */
async function freeName(api: Api, title: string, botName: string, marked?: (name: string) => string) {
  for (let number = 1; number <= 20; number++) {
    /* The mark and its underscore take 7 characters of the name. */
    const name = marked ? marked(linkName(title, botName, number, 7)) : linkName(title, botName, number);

    if (!(await getSet(api, name))) {
      return name;
    }
  }

  throw new Refused('Pick another pack name.');
}

function readTitle(title: unknown) {
  if (typeof title !== 'string' || !title.trim() || title.length > MAX_TITLE) {
    throw new Refused('Name your pack.');
  }

  return title.trim();
}

export function createPublisher(api: Api, owner: number, changed: (name: string) => void, people?: Pick<ReturnType<typeof createLogin>, 'ids' | 'mark'>) {
  let botName: Promise<string> | undefined;
  let busy = false;

  function bot() {
    botName ??= api<{ username: string }>('getMe').then((me) => me.username);
    botName.catch(() => (botName = undefined));
    return botName;
  }

  /* Telegram only lets a bot change the packs it made, and their names end with its own. */
  /* With log in, a marked pack is its publisher's, and any other is the owner's. */
  async function own(name: string, user: number) {
    const end = `_by_${await bot()}`;

    if (!name.endsWith(end)) {
      return false;
    }

    if (!people) {
      return true;
    }

    const [, start, tag] = MARKED.exec(name.slice(0, -end.length)) ?? [];
    const publisher = tag && people.ids.find((id) => people.mark(id, start + end) === tag);

    return publisher ? publisher === user : user === owner;
  }

  /* Adds the person's mark just before the bot's name, which ends the link. */
  const marked = (user: number, botName: string) =>
    people && ((name: string) => `${name.slice(0, -`_by_${botName}`.length)}_${people.mark(user, name)}_by_${botName}`);

  /* The name of a pack that may be changed, as sent by the page. */
  async function readName(name: unknown, user: number) {
    if (typeof name !== 'string' || parsePackName(name) !== name || !(await own(name, user))) {
      throw new Refused('You can only change your own packs.', 403);
    }

    return name;
  }

  function fail(response: ServerResponse, status: number, error: string) {
    response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error }));
  }

  /* One change at a time, with errors turned into messages for the page. */
  const change = (stopped: string, run: (body: Awaited<ReturnType<typeof readBody>>, response: ServerResponse, user: number) => Promise<void>) =>
    async function handle(request: IncomingMessage, response: ServerResponse, user: number) {
      if (!owner) {
        return fail(response, 503, 'Publishing is not set up. Add OWNER_ID to your settings file.');
      }

      /* shortcut: one change at a time for everyone, which also holds one large body in memory; queue per person if people often wait. */
      if (busy) {
        return fail(response, 409, 'A pack is already being changed.');
      }

      busy = true;

      try {
        await run(await readBody(request), response, user);
      } catch (error) {
        if (error instanceof Refused) {
          return fail(response, error.status, error.message);
        }

        console.error(error instanceof Error ? error.message : 'The change failed.');

        const message = error instanceof TelegramError ? `Telegram refused: ${error.message.replace(/^\w+: (Bad Request: )?/, '')}` : stopped;

        if (!response.headersSent) {
          return fail(response, 502, message);
        }

        response.end(`${JSON.stringify({ error: message })}\n`);
      } finally {
        busy = false;
      }
    };

  /* Replies with one line for each step, so the page can show how far it has got. */
  function stream(response: ServerResponse) {
    response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/x-ndjson' });
    return (data: unknown) => void response.write(`${JSON.stringify(data)}\n`);
  }

  const publish = change('Publishing stopped. Press Publish again to carry on.', async ({ link, title, stickers }, response, user) => {
    const packTitle = readTitle(title);
    const botName = await bot();
    const items = await readItems(api, stickers);

    /* The page sends a link back to carry on with it. Only the person's own links are taken. */
    const name = typeof link === 'string' && parsePackName(link) === link && (await own(link, user)) ? link : await freeName(api, packTitle, botName, marked(user, botName));
    const line = stream(response);

    line({ link: name, done: 0, total: items.length });

    /* Logged before starting, so an unfinished pack can be found. */
    console.log(`Publishing https://t.me/addstickers/${name}`);

    /* shortcut: it carries on by counting stickers, so a very late reply from Telegram could add one twice; compare the stickers if that happens. */
    const { set } = await publishPack(api, { name, title: packTitle, owner: user, items, onProgress: (done) => line({ done, total: items.length }) });

    changed(name);
    console.log(`Published https://t.me/addstickers/${name}`);
    line({ name, ids: set.stickers.map((sticker) => sticker.file_unique_id) });
    response.end();
  });

  const update = change('Updating stopped. Press Update again to carry on.', async (body, response, user) => {
    const name = await readName(body.name, user);
    const title = readTitle(body.title);

    const set = await getSet(api, name);

    if (!set) {
      throw new Refused('This pack is no longer on Telegram.', 404);
    }

    const items = await readItems(api, body.stickers, new Set(set.stickers.map((sticker) => sticker.file_unique_id)));
    const line = stream(response);

    console.log(`Updating https://t.me/addstickers/${name}`);

    try {
      const ids = await updatePack(api, { name, title, owner: user, items, onProgress: (done) => line({ done, total: items.length }) });

      line({ name, ids });
      response.end();
    } finally {
      changed(name);
    }
  });

  const remove = change('The pack may not have been deleted. Try again.', async (body, response, user) => {
    const name = await readName(body.name, user);

    /* A pack already deleted in Telegram counts as done. */
    if (await getSet(api, name)) {
      await api('deleteStickerSet', { name });
    }

    changed(name);
    console.log(`Deleted https://t.me/addstickers/${name}`);
    response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
    response.end('{}');
  });

  return { publish, update, remove, own };
}
