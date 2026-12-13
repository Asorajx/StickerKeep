import { firstBatch, type Format } from './lib.ts';
import { TelegramError, type StickerSet, type Upload, type createApi } from './telegram.ts';

export type Api = ReturnType<typeof createApi>;

/* One sticker to put in a pack: an existing file_id, or a local file to upload. */
export interface Item {
  format: Format;
  emoji: string[];
  fileId?: string;
  bytes?: Uint8Array<ArrayBuffer>;
}

/* Builds Telegram's InputSticker, attaching the file when it is a new upload. */
export function inputSticker(item: Item, field: string, files: Upload[]) {
  if (item.bytes) {
    /* A still sticker may be PNG or WebP, and its name has to say which. */
    const webp = item.format === 'static' && item.bytes[0] === 0x52;
    const extension = webp ? 'webp' : { static: 'png', animated: 'tgs', video: 'webm' }[item.format];
    files.push({ field, name: `${field}.${extension}`, bytes: item.bytes });
  }

  return { sticker: item.fileId ?? `attach://${field}`, format: item.format, emoji_list: item.emoji };
}

export async function getSet(api: Api, name: string) {
  try {
    return await api<StickerSet>('getStickerSet', { name });
  } catch (error) {
    if (error instanceof TelegramError && /STICKERSET_INVALID|not found/i.test(error.message)) {
      return null;
    }

    throw error;
  }
}

/* A read straight after a change may be out of date, so check a few times. */
export async function readUntil(api: Api, name: string, ready: (set: StickerSet) => boolean, pause = 1000) {
  for (let reads = 1; ; reads++) {
    const set = await getSet(api, name);

    if (set && ready(set)) {
      return { set, reads };
    }

    if (reads === 5) {
      throw new Error(`The pack did not update after ${reads} reads.`);
    }

    await new Promise((resolve) => setTimeout(resolve, pause));
  }
}

/* Creates the pack, or carries on from however many stickers it already holds. */
export async function publishPack(
  api: Api,
  pack: { name: string; title: string; owner: number; items: Item[]; onProgress?: (done: number) => void },
  stopAfter = Infinity,
  pause = 1000,
) {
  const { name, title, owner, items, onProgress } = pack;
  let set = await getSet(api, name);
  let slowReads = 0;
  const resumedAt = set?.stickers.length ?? 0;

  if (!set) {
    const count = firstBatch(items.length, stopAfter);
    const files: Upload[] = [];
    const stickers = items.slice(0, count).map((item, index) => inputSticker(item, `file${index}`, files));

    await api('createNewStickerSet', { user_id: owner, name, title, stickers }, files);
    ({ set } = await readUntil(api, name, (found) => found.stickers.length >= count, pause));
  }

  onProgress?.(set.stickers.length);

  for (let index = set.stickers.length; index < Math.min(items.length, stopAfter); index++) {
    const files: Upload[] = [];
    const sticker = inputSticker(items[index], 'file', files);

    await api('addStickerToSet', { user_id: owner, name, sticker }, files);

    const read = await readUntil(api, name, (found) => found.stickers.length > index, pause);
    set = read.set;
    slowReads += read.reads - 1;
    onProgress?.(index + 1);
  }

  return { set, resumedAt, slowReads };
}
