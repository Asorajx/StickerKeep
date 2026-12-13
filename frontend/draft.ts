import type { PackInfo } from '../shared/pack';

/* Telegram's limits for one pack and for one sticker. */
export const MAX_STICKERS = 120;
const MAX_EMOJIS = 20;

export type DraftSticker = Omit<PackInfo['stickers'][number], 'emoji'> & {
  pack: string;
  position: number;
  emoji: string[];
  /* Set only for your own files, which have no pack on Telegram. */
  source?: string;
  name?: string;
};

/* Splits typed text into emojis, or returns none when something else is in it. */
export function parseEmojis(text: string) {
  const parts = Array.from(new Intl.Segmenter().segment(text.replace(/\s/g, '')), (part) => part.segment);

  return parts.length <= MAX_EMOJIS && parts.every((part) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(part)) ? parts : [];
}

/* A sticker is never added twice, as Telegram would keep both copies. */
export function add(stickers: DraftSticker[], sticker: DraftSticker) {
  if (stickers.length >= MAX_STICKERS || stickers.some((other) => other.id === sticker.id)) {
    return false;
  }

  stickers.push(sticker);
  return true;
}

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
