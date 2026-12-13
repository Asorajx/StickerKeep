import { SERVER_PORT } from '../shared/pack.ts';
import { createPackServer } from './server.ts';
import { createApi, createDownload } from './telegram.ts';

const token = process.env.BOT_TOKEN;

if (!token) {
  console.error('BOT_TOKEN is not set. See docs/DEVELOPMENT.md.');
  process.exit(1);
}

/* Listening on 127.0.0.1 keeps the server off the network. */
createPackServer(createApi(token), createDownload(token)).listen(SERVER_PORT, '127.0.0.1', () => {
  console.log(`Server ready on port ${SERVER_PORT}.`);
});
