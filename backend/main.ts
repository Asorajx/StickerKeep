import { SERVER_PORT } from '../shared/pack.ts';
import { createLogin } from './login.ts';
import { createPackServer } from './server.ts';
import { createApi, createDownload } from './telegram.ts';

const token = process.env.BOT_TOKEN;

if (!token) {
  console.error('BOT_TOKEN is not set. See docs/DEVELOPMENT.md.');
  process.exit(1);
}

/* Packs are published under this Telegram account. Without it, importing still works. */
const owner = Number(process.env.OWNER_ID) || 0;

/* Logging in is asked for once BotFather's login details are in the settings file. */
const { LOGIN_ID: id, LOGIN_SECRET: secret, SESSION_KEY: key = '', APP_URL: url = 'http://localhost:5173' } = process.env;

if ((id || secret) && (!id || !secret || key.length < 32 || !owner)) {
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

/* Listening on 127.0.0.1 keeps the server off the network. */
createPackServer(createApi(token), createDownload(token), owner, login).listen(SERVER_PORT, '127.0.0.1', () => {
  console.log(`Server ready on port ${SERVER_PORT}.`);
});
