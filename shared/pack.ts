/* The local server listens here, and the development server passes /api requests on to it. */
export const SERVER_PORT = 8787;

/* Telegram's limits for one pack and for one sticker. */
export const MAX_STICKERS = 120;
export const MAX_TITLE = 64;
export const MAX_EMOJIS = 20;

/* Splits typed text into emojis, or returns none when something else is in it. */
export function parseEmojis(text: string) {
  const parts = Array.from(new Intl.Segmenter().segment(text.replace(/\s/g, '')), (part) => part.segment);

  return parts.length <= MAX_EMOJIS && parts.every((part) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(part)) ? parts : [];
}

export interface PackInfo {
  name: string;
  title: string;
  /* Set when your bot made the pack, so it can be changed. */
  own?: boolean;
  stickers: { id: string; format: 'static' | 'animated' | 'video'; emoji: string; preview: 'image' | 'video' | null }[];
}

/* Takes only the pack name out of a link. The link itself is never opened. */
export function parsePackName(text: string) {
  const match = /^(?:(?:https:\/\/)?t\.me\/addstickers\/)?([A-Za-z][A-Za-z0-9_]{0,63})\/?$/.exec(text.trim());

  return match?.[1] ?? null;
}
