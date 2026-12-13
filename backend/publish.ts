import { MAX_STICKERS } from '../shared/pack.ts';
import { firstBatch, type Format } from './lib.ts';
import { TelegramError, type StickerSet, type Upload, type createApi } from './telegram.ts';

export type Api = ReturnType<typeof createApi>;

/* One sticker to put in a pack: an existing file_id, or a local file to upload. */
export interface Item {
  format: Format;
  emoji: string[];
  fileId?: string;
  /* Its id in the pack being changed, when it is already there. */
  kept?: string;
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

/* Makes a published pack match the list, and returns the ids it then has, in order. */
/* It works from what the pack holds now, so running it again after a failure finishes the job. */
export async function updatePack(
  api: Api,
  pack: { name: string; title: string; owner: number; items: Item[]; onProgress?: (done: number) => void },
  pause = 1000,
) {
  const { name, title, owner, items, onProgress } = pack;
  let set = (await getSet(api, name))!;
  const wanted = items.map((item) => item.kept ?? '');
  const dropped = set.stickers.filter((sticker) => !wanted.includes(sticker.file_unique_id));
  /* A pack cannot be left empty, so one old sticker may have to wait for the new ones. */
  let held = dropped.length === set.stickers.length ? dropped.pop() : undefined;

  async function remove(sticker: StickerSet['stickers'][number]) {
    const count = set.stickers.length;

    await api('deleteStickerFromSet', { sticker: sticker.file_id });
    ({ set } = await readUntil(api, name, (found) => found.stickers.length < count, pause));
  }

  /* Old ones go first, so one added back again is not mistaken for the copy already there. */
  for (const sticker of dropped) {
    await remove(sticker);
  }

  for (const [index, item] of items.entries()) {
    if (!item.kept) {
      if (held && set.stickers.length >= MAX_STICKERS) {
        await remove(held);
        held = undefined;
      }

      const files: Upload[] = [];
      const sticker = inputSticker(item, 'file', files);
      const count = set.stickers.length;

      /* Telegram puts a new sticker at the end. */
      await api('addStickerToSet', { user_id: owner, name, sticker }, files);
      ({ set } = await readUntil(api, name, (found) => found.stickers.length > count, pause));
      wanted[index] = set.stickers.at(-1)!.file_unique_id;
    }

    onProgress?.(index + 1);
  }

  if (held) {
    await remove(held);
  }

  /* The copy read here is moved along with the real pack, so it does not need reading again. */
  for (const [index, id] of wanted.entries()) {
    const from = set.stickers.findIndex((sticker) => sticker.file_unique_id === id);

    if (from !== index) {
      const [sticker] = set.stickers.splice(from, 1);

      set.stickers.splice(index, 0, sticker);
      await api('setStickerPositionInSet', { sticker: sticker.file_id, position: index });
    }
  }

  /* shortcut: Telegram only reports a sticker's first emoji, so removing just the extra ones is missed; keep the full lists if that matters. */
  for (const [index, { kept, emoji }] of items.entries()) {
    if (kept && (emoji.length > 1 || emoji[0] !== set.stickers[index].emoji)) {
      await api('setStickerEmojiList', { sticker: set.stickers[index].file_id, emoji_list: emoji });
    }
  }

  if (set.title !== title) {
    await api('setStickerSetTitle', { name, title });
  }

  return wanted;
}
