import { generateKeyPairSync, sign } from 'node:crypto';
import { request as send } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createLogin } from '../backend/login.ts';
import { createPackServer } from '../backend/server.ts';
import { TelegramError } from '../backend/telegram.ts';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const good = () => ({ iss: 'https://oauth.telegram.org', aud: '123', exp: Math.floor(Date.now() / 1000) + 600, id: 42 as number | string });
let claims: Record<string, unknown> = good();
let alg = 'RS256';
let tamper = false;

/* A stand-in for Telegram's log in. It says nothing about how real Telegram behaves. */
function token() {
  const part = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url');
  const head = part({ alg, kid: 'one' });
  const body = part(claims);
  const signature = alg === 'none' ? '' : sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url');

  return `${head}.${tamper ? part({ ...claims, id: 42, extra: true }) : body}.${signature}`;
}

const telegram = (async (address: string | URL) =>
  Response.json(String(address).endsWith('/token') ? { id_token: token() } : { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'one' }] })) as typeof fetch;

const settings = { id: '123', secret: 'secret', key: 'k'.repeat(32), url: 'http://localhost:5173', owner: 42 };
const login = createLogin({ ...settings, invited: [43] }, telegram);

/* A stand-in for the bot's packs, holding only what these tests read. */
const packs = new Map([['old_by_test_bot', { name: 'old_by_test_bot', title: 'Old', stickers: [{ file_id: 'f', file_unique_id: 'u' }] }]]);
let publishedFor = 0;

const api = async (method: string, params: Record<string, any> = {}) => {
  if (method === 'getMe') {
    return { username: 'test_bot' };
  }

  if (method === 'createNewStickerSet') {
    publishedFor = params.user_id;
    packs.set(params.name, { name: params.name, title: params.title, stickers: [{ file_id: 'f', file_unique_id: 'u' }] });
  }

  if (method === 'deleteStickerSet') {
    packs.delete(params.name);
  }

  if (method === 'getStickerSet') {
    if (!packs.has(params.name)) {
      throw new TelegramError('getStickerSet: Bad Request: STICKERSET_INVALID');
    }

    return structuredClone(packs.get(params.name));
  }

  return true;
};

const server = createPackServer(api as never, (async () => null) as never, 42, login);

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await new Promise<void>((resolve) => void server.listen(0, '127.0.0.1', resolve));
});
afterAll(() => void server.close());

function call(path: string, cookie = '', site = 'same-origin', method = 'GET', body: unknown = {}) {
  const { port } = server.address() as AddressInfo;

  return new Promise<{ status?: number; cookies: string[]; location?: string; text: string }>((resolve) => {
    send({ host: '127.0.0.1', port, path, method, headers: { cookie, 'sec-fetch-site': site, 'content-type': 'application/json' } }, (response) => {
      let text = '';

      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => resolve({ status: response.statusCode, cookies: response.headers['set-cookie'] ?? [], location: response.headers.location, text }));
    }).end(method === 'POST' ? JSON.stringify(body) : undefined);
  });
}

const pair = (cookie: string) => cookie.split(';')[0];

/* Goes to Telegram and back, as a browser would. */
async function logIn(state?: string) {
  const started = await call('/api/login');
  const sent = new URL(started.location!);
  const back = await call(`/api/callback?code=abc&state=${state ?? sent.searchParams.get('state')}`, pair(started.cookies[0]), 'cross-site');

  return { sent, back, session: back.cookies.find((cookie) => cookie.startsWith('sk_session='))?.split(';')[0] };
}

test('lets the owner in, and keeps them in until they log out', async () => {
  claims = good();
  const { sent, back, session } = await logIn();

  expect(sent.origin).toBe('https://oauth.telegram.org');
  expect(sent.searchParams.get('code_challenge_method')).toBe('S256');
  expect(back.location).toBe('http://localhost:5173/');
  expect((await call('/api/packs/old_by_test_bot', session)).status).toBe(200);
  expect((await call('/api/logout', session, 'same-origin', 'POST')).cookies[0]).toContain('Max-Age=0');
});

test('accepts the account id sent as text', async () => {
  claims = { ...good(), id: '42' };
  expect((await logIn()).session).toBeDefined();
});

test('needs a log in for everything that uses the bot', async () => {
  expect((await call('/api/packs/a')).status).toBe(401);
  expect((await call('/api/publish', '', 'same-origin', 'POST')).status).toBe(401);
  expect((await call('/api/delete', 'sk_session=eyJ1c2VyIjo0Mn0.made-up', 'same-origin', 'POST')).status).toBe(401);
  expect((await call('/api/login', '', 'cross-site')).status).toBe(403);
});

test('refuses another account, and a statement it cannot trust', async () => {
  const refused = async () => (await logIn()).session;

  claims = { ...good(), id: 7 };
  expect((await logIn()).back.location).toBe('http://localhost:5173/?login=refused');

  for (const wrong of [{ aud: '999' }, { iss: 'https://example.com' }, { exp: 1 }]) {
    claims = { ...good(), ...wrong };
    expect(await refused()).toBeUndefined();
  }

  claims = { ...good(), id: 7 };
  tamper = true;
  expect(await refused()).toBeUndefined();
  tamper = false;

  claims = good();
  alg = 'none';
  expect(await refused()).toBeUndefined();
  alg = 'RS256';

  expect((await logIn('someone-else')).session).toBeUndefined();
});

/* Publishes one of the person's own files and returns the new pack's link name. */
async function publish(session: string, link?: string, title = 'My cats') {
  const file = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2]).toString('base64');
  const reply = await call('/api/publish', session, 'same-origin', 'POST', { link, title, stickers: [{ file, emoji: ['🙂'] }] });

  return JSON.parse(reply.text.trim().split('\n').at(-1)!).name as string;
}

async function session(id: number) {
  claims = { ...good(), id };
  return (await logIn()).session!;
}

const isOwn = async (session: string, name: string) => JSON.parse((await call(`/api/packs/${name}`, session)).text).own;
const change = async (session: string, path: string, name: string) => (await call(path, session, 'same-origin', 'POST', { name, title: 'x', stickers: [] })).status;

test('keeps each person to their own packs', async () => {
  const [owner, friend] = [await session(42), await session(43)];
  const theirs = await publish(friend);

  expect(theirs).toMatch(/^my_cats_[0-9a-f]{6}_by_test_bot$/);
  expect(publishedFor).toBe(43);
  expect([await isOwn(friend, theirs), await isOwn(owner, theirs)]).toEqual([true, false]);
  expect([await change(owner, '/api/update', theirs), await change(owner, '/api/delete', theirs)]).toEqual([403, 403]);

  const mine = await publish(owner, theirs);
  expect(mine).not.toBe(theirs);
  expect(await change(friend, '/api/delete', mine)).toBe(403);

  /* A pack from before the mark belongs to the owner. */
  expect([await isOwn(owner, 'old_by_test_bot'), await isOwn(friend, 'old_by_test_bot')]).toEqual([true, false]);
  expect(await change(friend, '/api/delete', theirs)).toBe(200);
});

test('puts the mark last, whatever the pack is called', async () => {
  const friend = await session(43);

  for (const title of ['Drawn by me', 'x by abc123 by y']) {
    const name = await publish(friend, undefined, title);

    expect(name).toMatch(/_[0-9a-f]{6}_by_test_bot$/);
    expect(await change(friend, '/api/delete', name)).toBe(200);
  }
});

test('refuses a cookie with unusual letters, without stopping the server', async () => {
  /* Node will not send these letters itself, so the check is called directly. */
  for (const name of ['sk_session', 'sk_login']) {
    expect(login.user({ headers: { cookie: `${name}=e30.${'a'.repeat(42)}é` } } as never)).toBe(0);
  }
});

test('stops a removed person at once', async () => {
  const friend = await session(43);
  const request = { headers: { cookie: friend } } as never;

  expect(login.user(request)).toBe(43);
  expect(createLogin(settings, telegram).user(request)).toBe(0);
});
