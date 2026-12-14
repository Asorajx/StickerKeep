import { get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createPackServer } from '../backend/server.ts';
import { createDownload, type Sticker } from '../backend/telegram.ts';

const TOKEN = '123456:fake_token_used_only_by_these_tests';
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const calls: string[] = [];

const sticker = (file_id: string, is_video = false, is_animated = false) => ({ file_id, file_unique_id: `id-${file_id}`, is_video, is_animated, emoji: '🙂' }) as Sticker;

/* A stand-in for Telegram. It says nothing about how real Telegram behaves. */
const api = async (method: string, params: Record<string, unknown> = {}) => {
  calls.push(method);

  if (method === 'getStickerSet') {
    return { name: params.name, title: 'Test', stickers: [sticker('png'), sticker('huge'), sticker('text'), sticker('broken', true), sticker('tgs', false, true)] };
  }

  return { file_path: params.file_id, file_size: params.file_id === 'huge' ? 2_000_000 : 8 };
};

const download = createDownload(TOKEN, async (address) => {
  if (String(address).endsWith('broken')) {
    throw new Error(`could not reach ${address}`);
  }

  return new Response(String(address).endsWith('png') ? PNG : 'plain text');
});

const server = createPackServer(api as never, download);

beforeAll(() => new Promise<void>((resolve) => void server.listen(0, '127.0.0.1', resolve)));
afterAll(() => void server.close());

function request(path: string, headers: Record<string, string> = {}) {
  const { port } = server.address() as AddressInfo;

  return new Promise<{ status?: number; type?: string; body: string }>((resolve) => {
    get({ host: '127.0.0.1', port, path, headers }, (response) => {
      let body = '';

      response.on('data', (chunk) => (body += chunk));
      response.on('end', () => resolve({ status: response.statusCode, type: response.headers['content-type'], body }));
    });
  });
}

test('lists a pack without file ids or paths', async () => {
  const { status, body } = await request('/api/packs/abc');

  expect(status).toBe(200);
  expect(JSON.parse(body).stickers[4]).toEqual({ id: 'id-tgs', format: 'animated', emoji: '🙂', preview: null });
  expect(body).not.toContain('file_');
});

test('serves a preview with the type read from the file', async () => {
  calls.length = 0;

  expect(await request('/api/packs/cached/0')).toMatchObject({ status: 200, type: 'image/png' });
  await request('/api/packs/cached/0');
  expect(calls.filter((method) => method === 'getStickerSet')).toHaveLength(1);
});

test('refuses bad names, positions and files', async () => {
  expect((await request('/api/packs/1abc')).status).toBe(404);
  expect((await request('/api/packs/abc/99')).status).toBe(404);
  expect((await request('/api/packs/abc/4')).status).toBe(404);
  expect((await request('/api/packs/abc/1')).status).toBe(502);
  expect((await request('/api/packs/abc/2')).status).toBe(502);
});

test('never lets the token out when a download fails', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { status, body } = await request('/api/packs/abc/3');
  const seen = body + log.mock.calls.join();

  expect(status).toBe(502);
  expect(seen).not.toContain(TOKEN);
  expect(seen).not.toContain('api.telegram.org');
  log.mockRestore();
});

test('tries a preview again, a few at a time', async () => {
  const tried = new Set<string>();
  let running = 0;
  let most = 0;

  /* Each file fails the first time it is asked for. */
  const slow = createDownload(TOKEN, async (address) => {
    most = Math.max(most, ++running);
    await new Promise((resolve) => setTimeout(resolve, 20));
    running--;

    if (!tried.has(String(address))) {
      tried.add(String(address));
      throw new Error('timed out');
    }

    return new Response(PNG);
  });
  const many = async (method: string, params: Record<string, unknown> = {}) =>
    method === 'getStickerSet' ? { name: 'many', title: 'Many', stickers: Array.from({ length: 20 }, (_, i) => sticker(`s${i}`)) } : { file_path: params.file_id, file_size: 8 };
  const other = createPackServer(many as never, slow);

  await new Promise<void>((resolve) => void other.listen(0, '127.0.0.1', resolve));

  const { port } = other.address() as AddressInfo;
  const statuses = await Promise.all(Array.from({ length: 20 }, (_, i) => fetch(`http://127.0.0.1:${port}/api/packs/many/${i}`).then((response) => response.status)));

  other.close();
  expect(statuses).toEqual(Array(20).fill(200));
  expect(most).toBe(6);
}, 15_000);

test('refuses other hosts and other websites', async () => {
  expect((await request('/api/packs/abc', { Host: 'evil.example' })).status).toBe(403);
  expect((await request('/api/packs/abc', { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
  expect((await request('/api/packs/abc', { 'Sec-Fetch-Site': 'same-site' })).status).toBe(403);
  expect((await request('/api/packs/abc', { 'Sec-Fetch-Site': 'same-origin' })).status).toBe(200);
});
