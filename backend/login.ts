import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify, type JsonWebKey } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const TELEGRAM = 'https://oauth.telegram.org';
const SESSION_SECONDS = 30 * 24 * 60 * 60;
/* Time allowed on Telegram's page before the log in has to be started again. */
const ATTEMPT_SECONDS = 10 * 60;

export interface LoginSettings {
  /* The Client ID and secret that BotFather shows. */
  id: string;
  secret: string;
  /* Signs the cookies, so they cannot be made up. */
  key: string;
  /* The address the app is opened at, such as http://localhost:5173. */
  url: string;
  /* The owner of the bot, and anyone else who may use the server. */
  owner: number;
  invited?: number[];
}

const random = () => randomBytes(32).toString('base64url');
const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString());

export function createLogin({ id, secret, key, url, owner, invited = [] }: LoginSettings, send: typeof fetch = fetch) {
  const redirect = `${url}/api/callback`;
  const ids = [owner, ...invited];

  const sign = (name: string, body: string) => createHmac('sha256', key).update(`${name}.${body}`).digest('base64url');

  /* A cookie holds its data and a signature, so a changed one is refused. */
  function setCookie(name: string, data: object, seconds: number) {
    const body = Buffer.from(JSON.stringify({ ...data, until: Date.now() + seconds * 1000 })).toString('base64url');
    const secure = url.startsWith('https:') ? '; Secure' : '';

    return `${name}=${body}.${sign(name, body)}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}`;
  }

  const dropCookie = (name: string) => `${name}=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0`;

  function readCookie(request: IncomingMessage, name: string) {
    const value = request.headers.cookie?.split('; ').find((cookie) => cookie.startsWith(`${name}=`))?.slice(name.length + 1);
    const [body = '', signature = ''] = value?.split('.') ?? [];
    const expected = Buffer.from(sign(name, body));
    const given = Buffer.from(signature);

    /* Compared as bytes, as an unusual letter takes more than one. */
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return null;
    }

    const data = decode(body);

    return data.until > Date.now() ? data : null;
  }

  /* Who is logged in, or 0. The list is checked each time, so removing someone works at once. */
  function user(request: IncomingMessage) {
    const session = readCookie(request, 'sk_session');

    return ids.includes(session?.user) ? (session.user as number) : 0;
  }

  /* Goes in a pack's link to show who published it. A different key would leave every marked pack to the owner. */
  const mark = (person: number, name: string) => createHmac('sha256', key).update(`pack.${person}.${name}`).digest('hex').slice(0, 6);

  function redirectTo(response: ServerResponse, location: string, cookies: string[] = []) {
    response.writeHead(302, { 'Cache-Control': 'no-store', 'Set-Cookie': cookies, Location: location });
    response.end();
  }

  /* Sends the browser to Telegram, keeping what is needed to check its answer. */
  function start(response: ServerResponse) {
    const state = random();
    const verifier = random();
    const query = new URLSearchParams({
      client_id: id,
      redirect_uri: redirect,
      response_type: 'code',
      scope: 'openid profile telegram:bot_access',
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });

    redirectTo(response, `${TELEGRAM}/auth?${query}`, [setCookie('sk_login', { state, verifier }, ATTEMPT_SECONDS)]);
  }

  /* Trades the code for Telegram's signed statement of who logged in. */
  async function readClaims(code: string, verifier: string) {
    const reply = await send(`${TELEGRAM}/token`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect, client_id: id, code_verifier: verifier }),
    });
    const [head = '', body = '', signature = ''] = String((await reply.json()).id_token ?? '').split('.');
    const { alg, kid } = decode(head);
    const published = await send(`${TELEGRAM}/.well-known/jwks.json`, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
    const jwk = ((await published.json()).keys as (JsonWebKey & { kid?: string })[]).find((other) => other.kid === kid);

    /* Only the one signing method is accepted, whatever the statement asks for. */
    if (alg !== 'RS256' || !jwk || !verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url'))) {
      throw new Error('The signature is not Telegram’s.');
    }

    const claims = decode(body);

    if (claims.iss !== TELEGRAM || String(claims.aud) !== id || !(claims.exp * 1000 > Date.now())) {
      throw new Error('The statement is for someone else or too old.');
    }

    return claims as { id?: number | string; sub?: string };
  }

  async function finish(request: IncomingMessage, response: ServerResponse) {
    const query = new URL(request.url!, url).searchParams;
    const attempt = readCookie(request, 'sk_login');
    const done = (result: string, ...cookies: string[]) => redirectTo(response, `${url}/${result}`, [dropCookie('sk_login'), ...cookies]);

    if (!attempt || !query.get('code') || query.get('state') !== attempt.state) {
      return done('?login=failed');
    }

    try {
      const claims = await readClaims(query.get('code')!, attempt.verifier);

      /* The id can arrive as text. */
      const person = Number(claims.id);

      if (!ids.includes(person)) {
        /* Shown so the owner can add it to INVITED_IDS. */
        console.log(`Log in refused for account id ${claims.id}, sub ${claims.sub}.`);
        return done('?login=refused');
      }

      done('', setCookie('sk_session', { user: person }, SESSION_SECONDS));
    } catch (error) {
      console.error(`Log in failed: ${error instanceof Error ? error.message : 'unknown'}`);
      done('?login=failed');
    }
  }

  function logOut(response: ServerResponse) {
    response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json', 'Set-Cookie': dropCookie('sk_session') });
    response.end('{}');
  }

  return { ids, user, mark, start, finish, logOut };
}
