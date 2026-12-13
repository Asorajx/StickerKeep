import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { TELEGRAM_STILL, TELEGRAM_VIDEO } from '../shared/limits.ts';
import { MAX_STICKERS, MAX_TITLE, parseEmojis, parsePackName } from '../shared/pack.ts';
import { detectFormat, linkName } from './lib.ts';
import { getSet, publishPack, type Api, type Item } from './publish.ts';
import { TelegramError, type Sticker, type StickerSet } from './telegram.ts';

/* Enough for 120 converted files at their largest, sent as text. */
const BODY_BYTES = 85_000_000;

const format = (sticker: Sticker) => (sticker.is_video ? 'video' : sticker.is_animated ? 'animated' : 'static');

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
    return JSON.parse(Buffer.concat(chunks).toString()) as { link?: unknown; title?: unknown; stickers?: unknown };
  } catch {
    throw new Refused('The request could not be read.');
  }
}

/* Turns what the page sent into stickers to publish. A pack's sticker is looked up again, so no file id comes from the page. */
async function readItems(api: Api, stickers: unknown) {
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

      item = { format: format(found), emoji: parseEmojis(emoji), fileId: found.file_id };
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
async function freeName(api: Api, title: string, botName: string) {
  for (let number = 1; number <= 20; number++) {
    const name = linkName(title, botName, number);

    if (!(await getSet(api, name))) {
      return name;
    }
  }

  throw new Refused('Pick another pack name.');
}

export function createPublisher(api: Api, owner: number) {
  let botName: Promise<string> | undefined;
  let busy = false;

  function fail(response: ServerResponse, status: number, error: string) {
    response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error }));
  }

  /* Replies with one line for each step, so the page can show how far it has got. */
  return async function publish(request: IncomingMessage, response: ServerResponse) {
    const line = (data: unknown) => response.write(`${JSON.stringify(data)}\n`);

    if (!owner) {
      return fail(response, 503, 'Publishing is not set up. Add OWNER_ID to your settings file.');
    }

    if (busy) {
      return fail(response, 409, 'A pack is already being published.');
    }

    busy = true;

    try {
      const { link, title, stickers } = await readBody(request);

      if (typeof title !== 'string' || !title.trim() || title.length > MAX_TITLE) {
        throw new Refused('Name your pack.');
      }

      const items = await readItems(api, stickers);

      botName ??= api<{ username: string }>('getMe').then((bot) => bot.username);
      botName.catch(() => (botName = undefined));

      /* The page sends a link back to carry on with it. Only this bot's links are taken. */
      const bot = await botName;
      const name = typeof link === 'string' && parsePackName(link) === link && link.endsWith(`_by_${bot}`) ? link : await freeName(api, title.trim(), bot);

      response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/x-ndjson' });
      line({ link: name, done: 0, total: items.length });

      /* Logged before starting, so an unfinished pack can be found. */
      console.log(`Publishing https://t.me/addstickers/${name}`);

      /* shortcut: it carries on by counting stickers, so a very late reply from Telegram could add one twice; compare the stickers if that happens. */
      await publishPack(api, { name, title: title.trim(), owner, items, onProgress: (done) => line({ done, total: items.length }) });

      console.log(`Published https://t.me/addstickers/${name}`);
      line({ name });
      response.end();
    } catch (error) {
      if (error instanceof Refused) {
        return fail(response, error.status, error.message);
      }

      console.error(error instanceof Error ? error.message : 'Publishing failed.');

      const message =
        error instanceof TelegramError
          ? `Telegram refused: ${error.message.replace(/^\w+: (Bad Request: )?/, '')}`
          : 'Publishing stopped. Press Publish again to carry on.';

      if (!response.headersSent) {
        return fail(response, 502, message);
      }

      line({ error: message });
      response.end();
    } finally {
      busy = false;
    }
  };
}
