import { generateKeyPairSync, sign } from 'node:crypto';
import { request as send } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createLogin } from '../backend/login.ts';
import { createPackServer } from '../backend/server.ts';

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

const login = createLogin({ id: '123', secret: 'secret', key: 'k'.repeat(32), url: 'http://localhost:5173', owner: 42 }, telegram);
const server = createPackServer((async () => ({ name: 'a', title: 'A', stickers: [] })) as never, (async () => null) as never, 42, login);

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await new Promise<void>((resolve) => void server.listen(0, '127.0.0.1', resolve));
});
afterAll(() => void server.close());

function call(path: string, cookie = '', site = 'same-origin', method = 'GET') {
  const { port } = server.address() as AddressInfo;

  return new Promise<{ status?: number; cookies: string[]; location?: string }>((resolve) => {
    send({ host: '127.0.0.1', port, path, method, headers: { cookie, 'sec-fetch-site': site, 'content-type': 'application/json' } }, (response) => {
      response.resume();
      response.on('end', () => resolve({ status: response.statusCode, cookies: response.headers['set-cookie'] ?? [], location: response.headers.location }));
    }).end(method === 'POST' ? '{}' : undefined);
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
  expect((await call('/api/packs/a', session)).status).toBe(200);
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
