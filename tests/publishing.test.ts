import { request as send } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { linkName } from '../backend/lib.ts';
import { inputSticker } from '../backend/publish.ts';
import { createPackServer } from '../backend/server.ts';
import { createDownload, TelegramError, type StickerSet, type Upload } from '../backend/telegram.ts';

const WEBM = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2]).toString('base64');
const NAME = 'mine_by_test_bot';

/* A stand-in for Telegram that keeps packs in memory. It says nothing about how real Telegram behaves. */
let sets: Map<string, StickerSet>;
let loseReplyAt = 0;
let pause: Promise<void> | undefined;

const sticker = (id: string) => ({ file_id: `file-${id}`, file_unique_id: id, is_video: false, is_animated: false }) as StickerSet['stickers'][number];

const api = async (method: string, params: Record<string, any> = {}, files: Upload[] = []) => {
  await pause;

  if (method === 'getMe') {
    return { username: 'test_bot' };
  }

  if (method === 'getStickerSet') {
    const set = sets.get(params.name);

    if (!set) {
      throw new TelegramError('getStickerSet: Bad Request: STICKERSET_INVALID');
    }

    return structuredClone(set);
  }

  if (method === 'createNewStickerSet') {
    sets.set(params.name, { name: params.name, title: params.title, stickers: params.stickers.map((item: { sticker: string }) => sticker(item.sticker)) });
    return true;
  }

  const set = sets.get(params.name)!;

  set.stickers.push(sticker(params.sticker.sticker));

  /* The sticker was added, but the reply never arrived. */
  if (set.stickers.length === loseReplyAt) {
    loseReplyAt = 0;
    throw new Error(`addStickerToSet: no reply, ${files.length} files`);
  }

  return true;
};

let server: ReturnType<typeof createPackServer>;

beforeEach(async () => {
  sets = new Map([['source', { name: 'source', title: 'Source', stickers: ['a', 'b', 'c'].map(sticker) }]]);
  server = createPackServer(api as never, createDownload('1:fake'), 42);
  await new Promise<void>((resolve) => void server.listen(0, '127.0.0.1', resolve));
});
afterEach(() => void server.close());

const picked = (id: string) => ({ pack: 'source', id, emoji: ['🙂'] });
const pack = { title: 'Mine', stickers: [picked('a'), picked('b'), picked('c'), { file: WEBM, emoji: ['🙂'] }] };

function publish(body: unknown, headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' }, to = server) {
  const { port } = to.address() as AddressInfo;

  return new Promise<{ status?: number; lines: any[] }>((resolve) => {
    const call = send({ host: '127.0.0.1', port, path: '/api/publish', method: 'POST', headers: { 'content-type': 'application/json', ...headers } }, (response) => {
      let text = '';

      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => resolve({ status: response.statusCode, lines: text.trim().split('\n').map((line) => JSON.parse(line)) }));
    });

    call.end(JSON.stringify(body));
  });
}

test('publishes pack stickers and your own file, reporting progress', async () => {
  const { lines } = await publish(pack);

  expect(lines.at(-1)).toEqual({ name: NAME });
  expect(lines.at(-2)).toEqual({ done: 4, total: 4 });
  expect(sets.get(NAME)!.stickers.map((item) => item.file_unique_id)).toEqual(['file-a', 'file-b', 'file-c', 'attach://file']);
});

test('carries on after a lost reply without adding a sticker twice', async () => {
  loseReplyAt = 3;
  const { lines } = await publish(pack);

  expect(lines.at(-1)).toEqual({ error: 'Publishing stopped. Press Publish again to carry on.' });
  expect((await publish({ ...pack, link: lines[0].link })).lines.at(-1)).toEqual({ name: NAME });
  expect(sets.get(NAME)!.stickers).toHaveLength(4);
});

test('publishes your own still picture beside a video', async () => {
  const still = Buffer.from('RIFF0000WEBPVP8L').toString('base64');
  const uploads: string[] = [];

  await publish({ ...pack, stickers: [{ file: still, emoji: ['🙂'] }, { file: WEBM, emoji: ['🙂'] }] });
  expect(sets.get(NAME)!.stickers).toHaveLength(2);
  inputSticker({ format: 'static', emoji: [], bytes: new Uint8Array(Buffer.from('RIFF')) }, 'file', uploads as never);
  expect(uploads).toMatchObject([{ name: 'file.webp' }]);
});

test('never adds to an older pack with the same name', async () => {
  await publish(pack);
  expect((await publish(pack)).lines.at(-1)).toEqual({ name: 'mine_2_by_test_bot' });
  expect(sets.get(NAME)!.stickers).toHaveLength(4);
});

test('makes a link Telegram accepts from any title', () => {
  expect(linkName('  My Cats!! (été) ', 'b_bot')).toBe('my_cats_ete_by_b_bot');
  expect(linkName('2024 wins', 'b_bot', 3)).toBe('pack_2024_wins_3_by_b_bot');
  expect(linkName('🐱', 'b_bot')).toBe('pack_by_b_bot');
  expect(linkName('ab '.repeat(40), 'b_bot')).toHaveLength(64);
});

test('publishes one pack at a time', async () => {
  let go!: () => void;

  pause = new Promise((resolve) => (go = resolve));

  const first = publish(pack);

  await new Promise((resolve) => setTimeout(resolve, 50));
  expect((await publish(pack)).status).toBe(409);
  go();
  pause = undefined;
  expect((await first).lines.at(-1)).toHaveProperty('name');
});

test('refuses requests from other places and stickers it cannot trust', async () => {
  expect((await publish(pack, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
  expect((await publish(pack, {})).status).toBe(403);
  expect((await publish({ ...pack, stickers: [picked('gone')] })).status).toBe(400);
  expect((await publish({ ...pack, stickers: [picked('a'), picked('a')] })).status).toBe(400);
  expect((await publish({ ...pack, stickers: [{ file: 'aGVsbG8=', emoji: ['🙂'] }] })).status).toBe(400);
  expect((await publish({ ...pack, stickers: [{ ...picked('a'), emoji: ['x'] }] })).status).toBe(400);
  expect((await publish({ ...pack, title: ' ' })).status).toBe(400);
  expect(sets.size).toBe(1);
});

test('does not publish without an owner', async () => {
  const unset = createPackServer(api as never, createDownload('1:fake'));

  await new Promise<void>((resolve) => void unset.listen(0, '127.0.0.1', resolve));
  expect((await publish(pack, undefined, unset)).status).toBe(503);
  unset.close();
});
