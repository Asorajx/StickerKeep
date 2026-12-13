import { TELEGRAM_STILL, TELEGRAM_VIDEO } from '../shared/limits';
import { MAX_STICKERS, parseEmojis, parsePackName, type PackInfo } from '../shared/pack';

export { MAX_STICKERS, parseEmojis };

export type DraftSticker = Omit<PackInfo['stickers'][number], 'emoji'> & {
  pack: string;
  position: number;
  emoji: string[];
  /* Set only for your own files, which have no pack on Telegram. */
  source?: string;
  name?: string;
  file?: Blob;
  /* Its id in the published pack, once it is there. */
  remote?: string;
};

/* The pack as it is kept in the browser. Preview addresses die with the page, so they are left out. */
export interface SavedPack {
  version: 1;
  title: string;
  stickers: DraftSticker[];
  /* The Telegram pack this one updates. */
  published?: string;
}

export function toSaved(title: string, stickers: DraftSticker[], published = ''): SavedPack {
  return { version: 1, title, stickers: stickers.map(({ source: _, ...sticker }) => ({ ...sticker, emoji: [...sticker.emoji] })), ...(published && { published }) };
}

/* A saved copy that is broken or from another version is ignored, so it never stops the page. */
export function readSaved(record: unknown): SavedPack | null {
  const pack = record as SavedPack | null;

  if (pack?.version !== 1 || typeof pack.title !== 'string' || !Array.isArray(pack.stickers)) {
    return null;
  }

  const stickers = pack.stickers
    .filter((sticker) => typeof sticker?.id === 'string' && Array.isArray(sticker.emoji) && (sticker.file instanceof Blob || (sticker.pack && Number.isInteger(sticker.position))))
    .map((sticker) => ({ ...sticker, emoji: parseEmojis(sticker.emoji.join('')) }));

  return { version: 1, title: pack.title, stickers, ...(typeof pack.published === 'string' && parsePackName(pack.published) === pack.published && { published: pack.published }) };
}

/* One of your own files, already converted to a sticker. */
export interface SavedFile {
  id: string;
  name: string;
  file: Blob;
  still: boolean;
  savedAt: number;
}

/* The oldest first. Broken or oversized copies are left out. */
export function readFiles(records: unknown[]) {
  return (records as (Partial<SavedFile> | null)[])
    .filter((record): record is SavedFile => typeof record?.id === 'string' && typeof record.name === 'string' && record.file instanceof Blob && record.file.size <= (record.still ? TELEGRAM_STILL : TELEGRAM_VIDEO).bytes)
    .sort((a, b) => a.savedAt - b.savedAt);
}

/* Two packs with the same name, order and emojis count as the same. */
export function fingerprint(title: string, stickers: DraftSticker[]) {
  return JSON.stringify([title, stickers.map((sticker) => [sticker.id, sticker.emoji])]);
}

/* What the list of saved packs says about one. */
export function describeSaved({ title, stickers }: SavedPack) {
  return { name: title.trim() || 'Untitled', count: `${stickers.length} ${stickers.length === 1 ? 'sticker' : 'stickers'}` };
}

/* The pack to open with the page: the one open before, or else the newest. An empty id means a new pack was open. */
export function pickSaved<T extends { id: string }>(newestFirst: T[], last: string | null) {
  return last === '' ? undefined : (newestFirst.find((entry) => entry.id === last) ?? newestFirst[0]);
}

/* A sticker is never added twice, as Telegram would keep both copies. */
export function add(stickers: DraftSticker[], sticker: DraftSticker) {
  if (stickers.length >= MAX_STICKERS || stickers.some((other) => other.id === sticker.id)) {
    return false;
  }

  stickers.push(sticker);
  return true;
}

/* Adds several at once. Those already in are skipped, and those that did not fit are counted. */
export function addAll(stickers: DraftSticker[], incoming: DraftSticker[]) {
  let added = 0;
  let left = 0;

  for (const sticker of incoming) {
    if (add(stickers, sticker)) {
      added++;
    } else if (!stickers.some((other) => other.id === sticker.id)) {
      left++;
    }
  }

  return { added, left };
}

type Area = { left: number; top: number; right: number; bottom: number };

export const overlaps = (a: Area, b: Area) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export function move(stickers: DraftSticker[], from: number, to: number) {
  if (stickers[from] && stickers[to]) {
    stickers.splice(to, 0, ...stickers.splice(from, 1));
  }
}

export function remove(stickers: DraftSticker[], id: string) {
  const index = stickers.findIndex((sticker) => sticker.id === id);

  if (index >= 0) {
    stickers.splice(index, 1);
  }
}
