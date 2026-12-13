import { expect, test } from 'vitest';
import { add, move, parseEmojis, remove, type DraftSticker } from '../frontend/draft';

const sticker = (id: string): DraftSticker => ({ id, pack: 'abc', position: 0, format: 'static', preview: 'image', emoji: ['🙂'] });
const ids = (stickers: DraftSticker[]) => stickers.map(({ id }) => id).join('');

test('adds each sticker once, up to the pack limit', () => {
  const stickers: DraftSticker[] = [];

  expect(add(stickers, sticker('a'))).toBe(true);
  expect(add(stickers, sticker('a'))).toBe(false);

  for (let index = 0; index < 130; index++) {
    add(stickers, sticker(`n${index}`));
  }

  expect(stickers).toHaveLength(120);
});

test('reorders and removes, ignoring positions outside the pack', () => {
  const stickers = [sticker('a'), sticker('b'), sticker('c')];

  move(stickers, 2, 0);
  expect(ids(stickers)).toBe('cab');
  move(stickers, 0, -1);
  move(stickers, 2, 3);
  remove(stickers, 'a');
  remove(stickers, 'missing');
  expect(ids(stickers)).toBe('cb');
});

test('accepts only emojis', () => {
  expect(parseEmojis('🙂 👨‍👩‍👧 🇸🇬 1️⃣')).toEqual(['🙂', '👨‍👩‍👧', '🇸🇬', '1️⃣']);
  expect(parseEmojis('🙂a')).toEqual([]);
  expect(parseEmojis('1')).toEqual([]);
  expect(parseEmojis('🙂'.repeat(21))).toEqual([]);
});
