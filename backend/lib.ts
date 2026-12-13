import { isAnimatedWebp } from '../shared/format.ts';
import { parsePackName } from '../shared/pack.ts';

export type Format = 'static' | 'animated' | 'video';

/* Reads "link#1,3" as a pack name and the sticker numbers picked from it. */
export function parseSelection(text: string) {
  const [link, numbers = ''] = text.split('#');
  const name = parsePackName(link);
  const picks = numbers.split(',').map(Number);

  return name && picks.every((pick) => Number.isInteger(pick) && pick > 0) ? { name, picks } : null;
}

/* The file's first bytes show its real type, whatever its name says. */
export function detectFormat(bytes: Uint8Array): Format | null {
  const head = String.fromCharCode(...bytes.subarray(0, 12));

  if (head.startsWith('\x1a\x45\xdf\xa3')) {
    return 'video';
  }

  if (head.startsWith('\x1f\x8b')) {
    return 'animated';
  }

  if (head.startsWith('\x89PNG')) {
    return 'static';
  }

  /* An animated WebP has to be converted to WebM first. */
  const stillWebp = head.startsWith('RIFF') && head.endsWith('WEBP') && !isAnimatedWebp(bytes);

  return stillWebp ? 'static' : null;
}

/* Telegram requires the name to end with the bot's username. */
export function packName(botUsername: string, suffix: string) {
  return `poc_${suffix}_by_${botUsername}`;
}

/* The link's name, made from the pack's title. Telegram wants it to start with a letter, have no double underscores and stay within 64 characters. */
export function linkName(title: string, botUsername: string, number = 1) {
  const end = `${number > 1 ? `_${number}` : ''}_by_${botUsername}`;
  const words = title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g)?.join('_') ?? '';
  const start = /^[a-z]/.test(words) ? words : ['pack', words].filter(Boolean).join('_');

  return `${start.slice(0, 64 - end.length).replace(/_$/, '')}${end}`;
}

/* How many stickers to send when creating the pack. The rest are added one at a time. */
export function firstBatch(total: number, stopAfter = Infinity) {
  return Math.min(50, Math.ceil(total / 2), stopAfter);
}
