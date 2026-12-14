import { SERVER_PORT } from '../shared/pack.ts';
import { createLogin } from './login.ts';
import { createPackServer } from './server.ts';
import { readSite } from './site.ts';
import { createApi, createDownload } from './telegram.ts';

const token = process.env.BOT_TOKEN;

if (!token) {
  console.error('BOT_TOKEN is not set. See docs/DEVELOPMENT.md.');
  process.exit(1);
}

/* Packs are published under this Telegram account. Without it, importing still works. */
const owner = Number(process.env.OWNER_ID) || 0;

/* Logging in is asked for once BotFather's login details are in the settings file. */
const { LOGIN_ID: id, LOGIN_SECRET: secret, SESSION_KEY: key = '' } = process.env;

/* The address the app is opened at. Render gives its own. */
const url = new URL(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173').origin;

/* A web address means the server is online, where anyone can reach it. */
const online = url.startsWith('https:');

if ((online || id || secret) && (!id || !secret || key.length < 32 || !owner)) {
  console.error('Logging in needs LOGIN_ID, LOGIN_SECRET, OWNER_ID and a SESSION_KEY of 32 characters or more. See docs/DEVELOPMENT.md.');
  process.exit(1);
}

/* Other accounts that may log in, as numbers separated by commas. */
const invited = (process.env.INVITED_IDS ?? '').split(',').map((part) => part.trim()).filter(Boolean);

if (invited.some((part) => !/^[1-9]\d*$/.test(part))) {
  console.error('INVITED_IDS must be Telegram account numbers separated by commas.');
  process.exit(1);
}

const login = id && secret ? createLogin({ id, secret, key, url, owner, invited: invited.map(Number) }) : undefined;

/* Online, this server also gives out the built website. */
const web = online ? { host: new URL(url).host, files: readSite('dist') } : undefined;
const port = online ? Number(process.env.PORT) || 10_000 : SERVER_PORT;

/* Listening on 127.0.0.1 keeps a local server off the network. */
createPackServer(createApi(token), createDownload(token), owner, login, web).listen(port, online ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Server ready on port ${port}.`);
});
