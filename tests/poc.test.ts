import { expect, test } from 'vitest';
import { detectFormat, firstBatch, parseSelection } from '../backend/lib.ts';
import { publishPack, type Item } from '../backend/publish.ts';
import { createApi } from '../backend/telegram.ts';
import { parsePackName } from '../shared/pack.ts';

test('takes only the pack name from a link', () => {
  expect(parsePackName('https://t.me/addstickers/My_Pack1')).toBe('My_Pack1');
  expect(parsePackName('t.me/addstickers/abc/')).toBe('abc');
  expect(parsePackName('https://evil.example/addstickers/abc')).toBeNull();
  expect(parsePackName('https://t.me/addstickers/abc?x=1')).toBeNull();
  expect(parseSelection('abc#1,3')).toEqual({ name: 'abc', picks: [1, 3] });
  expect(parseSelection('abc')).toBeNull();
});

test('reads the sticker format from the file itself', () => {
  const bytes = (text: string) => Uint8Array.from(text, (character) => character.charCodeAt(0));

  expect(detectFormat(bytes('\x1a\x45\xdf\xa3'))).toBe('video');
  expect(detectFormat(bytes('\x1f\x8b'))).toBe('animated');
  expect(detectFormat(bytes('RIFF\0\0\0\0WEBPVP8 '))).toBe('static');
  expect(detectFormat(bytes('RIFF\0\0\0\0WEBPVP8X\0\0\0\0\x02'))).toBeNull();
});

test('sends half the stickers first, never more than 50', () => {
  expect(firstBatch(3)).toBe(2);
  expect(firstBatch(120)).toBe(50);
  expect(firstBatch(6, 1)).toBe(1);
});

/* A stand-in that only checks the resume steps. It says nothing about real Telegram. */
function standIn() {
  const pack: unknown[] = [];
  const calls: string[] = [];
  const send = (async (url: string, options: { body: FormData }) => {
    const method = url.split('/').at(-1)!;
    calls.push(method);

    if (method === 'getStickerSet') {
      const reply = pack.length ? { ok: true, result: { stickers: pack } } : { ok: false, description: 'STICKERSET_INVALID' };

      return Response.json(reply);
    }

    const added = method === 'createNewStickerSet' ? JSON.parse(options.body.get('stickers') as string) : [{}];
    pack.push(...added);

    return Response.json({ ok: true, result: true });
  }) as typeof fetch;

  return { api: createApi('secret', send), pack, calls };
}

test('continues an interrupted pack without sending anything twice', async () => {
  const { api, pack, calls } = standIn();
  const items: Item[] = [1, 2, 3, 4, 5].map((number) => ({ format: 'static', emoji: ['⭐'], fileId: `id${number}` }));
  const request = { name: 'n', title: 't', owner: 1, items };

  await publishPack(api, request, 3, 0);
  expect(pack).toHaveLength(3);

  const result = await publishPack(api, request, Infinity, 0);
  expect(result.resumedAt).toBe(3);
  expect(pack).toHaveLength(5);
  expect(calls.filter((method) => method === 'createNewStickerSet')).toHaveLength(1);
});

test('keeps the token out of error messages', async () => {
  const failing = (async (url: string) => {
    throw new Error(url);
  }) as typeof fetch;

  await expect(createApi('secret', failing)('getMe')).rejects.toThrow(/^getMe: no reply/);
});

test('sends no body when there is nothing to send', async () => {
  const bodies: unknown[] = [];
  const send = (async (_url: string, options: { body?: unknown }) => {
    bodies.push(options.body);

    return Response.json({ ok: true, result: true });
  }) as typeof fetch;

  await createApi('secret', send)('getMe');
  expect(bodies).toEqual([undefined]);
});
