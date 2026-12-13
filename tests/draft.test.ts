import { expect, test } from 'vitest';
import { add, addAll, describeSaved, fingerprint, move, overlaps, parseEmojis, pickSaved, readFiles, readSaved, remove, toSaved, type DraftSticker } from '../frontend/draft';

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

test('saves a pack without its preview addresses, and reads it back', () => {
  const own = { ...sticker('a'), pack: '', file: new Blob(['x']), source: 'blob:a' };
  const saved = toSaved('Mine', [own, sticker('b')]);

  expect(saved.stickers[0]).not.toHaveProperty('source');
  expect(readSaved(saved)).toEqual(saved);
  expect(fingerprint(saved.title, saved.stickers)).toBe(fingerprint('Mine', [own, sticker('b')]));
  expect(fingerprint('Mine', [sticker('b'), own])).not.toBe(fingerprint('Mine', [own, sticker('b')]));
});

test('ignores a saved copy it cannot use', () => {
  expect(readSaved(undefined)).toBeNull();
  expect(readSaved({ version: 2, title: '', stickers: [] })).toBeNull();
  expect(readSaved({ version: 1, title: 'x', stickers: [null, { id: 'a', emoji: [] }] })!.stickers).toEqual([]);
});

test('keeps only a usable published link', () => {
  expect(readSaved(toSaved('x', [], 'cats_by_bot'))!.published).toBe('cats_by_bot');
  expect(readSaved(toSaved('x', []))).not.toHaveProperty('published');
  expect(readSaved({ version: 1, title: 'x', stickers: [], published: '../secret' })).not.toHaveProperty('published');
});

test('labels a saved pack, and picks the one to open', () => {
  expect(describeSaved(toSaved(' ', [sticker('a')]))).toEqual({ name: 'Untitled', count: '1 sticker' });
  expect(describeSaved(toSaved('Cats', [])).count).toBe('0 stickers');

  const entries = [{ id: 'new' }, { id: 'old' }];

  expect(pickSaved(entries, 'old')?.id).toBe('old');
  expect(pickSaved(entries, 'gone')?.id).toBe('new');
  expect(pickSaved(entries, null)?.id).toBe('new');
  expect(pickSaved(entries, '')).toBeUndefined();
});

test('reads back your files, oldest first, and leaves out unusable ones', () => {
  const record = (id: string, savedAt: number, bytes = 1) => ({ id, name: id, file: new Blob([new Uint8Array(bytes)]), still: false, savedAt });
  const records = [record('b', 2), null, { id: 'c', name: 'c' }, record('big', 0, 300_000), record('a', 1)];

  expect(readFiles(records).map(({ id }) => id)).toEqual(['a', 'b']);
});

test('adds a selection, skipping duplicates and counting what does not fit', () => {
  const stickers = Array.from({ length: 119 }, (_, index) => sticker(`n${index}`));

  expect(addAll(stickers, [sticker('n0'), sticker('a'), sticker('b')])).toEqual({ added: 1, left: 1 });
  expect(stickers).toHaveLength(120);

  const area = { left: 0, top: 0, right: 10, bottom: 10 };

  expect(overlaps(area, { left: 9, top: 9, right: 20, bottom: 20 })).toBe(true);
  expect(overlaps(area, { left: 11, top: 0, right: 20, bottom: 10 })).toBe(false);
});
