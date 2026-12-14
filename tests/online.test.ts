import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request as send } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createPackServer } from '../backend/server.ts';
import { readSite } from '../backend/site.ts';

const folder = mkdtempSync(join(tmpdir(), 'site-'));
mkdirSync(join(folder, 'assets'));
writeFileSync(join(folder, 'index.html'), '<!doctype html>');
writeFileSync(join(folder, 'assets', 'app.js'), '1');

/* A stand-in for the login: the account is whatever the request says it is. */
const login = {
  user: (request: { headers: Record<string, unknown> }) => Number(request.headers['x-user']) || 0,
  finish: (_: unknown, response: { end: () => void }) => response.end(),
  ids: [42, 43],
};

const api = async () => ({ name: 'a', title: 'A', stickers: [] });
let server: ReturnType<typeof createPackServer>;

beforeAll(async () => {
  server = createPackServer(api as never, (async () => null) as never, 42, login as never, { host: 'stickers.example', files: readSite(folder) });
  await new Promise<void>((resolve) => void server.listen(0, '127.0.0.1', resolve));
});
afterAll(() => {
  server.close();
  rmSync(folder, { recursive: true });
});

function call(path: string, headers: Record<string, string> = {}, method = 'GET') {
  const { port } = server.address() as AddressInfo;

  return new Promise<{ status?: number; headers: Record<string, unknown>; text: string }>((resolve) => {
    send({ host: '127.0.0.1', port, path, method, headers: { host: 'stickers.example', ...headers } }, (response) => {
      let text = '';

      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, text }));
    }).end();
  });
}

test('gives the website to anyone, including by a link on another website', async () => {
  const from = { 'sec-fetch-site': 'cross-site' };

  for (const path of ['/', '/?login=failed', '/assets/app.js']) {
    expect((await call(path, from)).status).toBe(200);
  }

  expect((await call('/')).headers['x-frame-options']).toBe('DENY');
  expect((await call('/assets/app.js')).headers['cache-control']).toContain('immutable');
});

test('gives out nothing else', async () => {
  for (const path of ['/../backend/main.ts', '/package.json', '/assets']) {
    expect((await call(path)).status).toBe(404);
  }

  expect((await call('/', { host: 'other.example' })).status).toBe(403);
  expect((await call('/api/packs/a')).status).toBe(401);
  expect((await call('/api/packs/a', { 'x-user': '42', 'sec-fetch-site': 'cross-site' })).status).toBe(403);
});

test('slows down an account that asks too much, and only that one', { timeout: 30_000 }, async () => {
  const statuses = async (count: number, user: string, method = 'GET', path = '/api/packs/a') => {
    const all: (number | undefined)[] = [];

    /* Sent a few at a time, as a browser does. */
    while (all.length < count) {
      const replies = await Promise.all(Array.from({ length: Math.min(20, count - all.length) }, () => call(path, { 'x-user': user }, method)));
      all.push(...replies.map((reply) => reply.status));
    }

    return all;
  };

  /* A full pack and its previews fit well inside the limit. */
  expect(await statuses(600, '42')).not.toContain(429);
  expect(await statuses(1, '42')).toEqual([429]);
  expect(await statuses(1, '43')).toEqual([200]);
  expect(await statuses(10, '43', 'POST', '/api/publish')).not.toContain(429);
  expect(await statuses(1, '43', 'POST', '/api/publish')).toEqual([429]);
  expect(await statuses(60, '', 'GET', '/api/callback')).not.toContain(429);
  expect(await statuses(1, '', 'GET', '/api/callback')).toEqual([429]);
});
