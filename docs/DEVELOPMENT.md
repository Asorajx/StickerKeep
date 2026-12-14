# Development

How to build and test StickerKeep from source.

## Setup

You'll need Node.js 24 and npm. Open a terminal in the project folder and install the dependencies:

```bash
npm install
```

If PowerShell blocks npm, use `npm.cmd` instead of `npm`.

## Commands

```bash
npm run dev      # start the development server and the local server
npm run build    # type-check and build
npm run preview  # serve the built pages
npm test         # unit tests
```

## Folders

| Folder | Holds |
|---|---|
| `assets/licenses/` | Third-party licence notices, copied into the built site |
| `frontend/` | Code for the pages, including the converter |
| `assets/icons/` | Keepi's drawing, and the still one for the logo and tab |
| `frontend/mascot/` | Keepi's moods, styles and preview page code |
| `frontend/vendor/` | Third-party code, with its licence |
| `backend/` | Local server, Telegram requests and pack publishing |
| `shared/` | Sticker limits, file type checks and pack links |
| `tests/` | Unit tests |
| `poc/` | Script and test stickers for trying Telegram's behaviour |
| `docs/` | Documentation |

## Licence notices

Update `assets/licenses/THIRD_PARTY_LICENSES.txt` when software that ships with the app is added, removed or updated. A unit test fails when the version of Mediabunny in it is out of date.

## Pages

- `index.html` is the app. It converts files, imports Telegram packs and publishes a pack. Importing and publishing need the local server.
- `keepi.html` previews the mascot's moods and colours. It is served by `npm run dev` and is not part of the build.

## Local server

The app reads and publishes through a server on your computer, which holds the bot token. It listens only on `127.0.0.1` and refuses requests from other websites.

Make a settings file named `.stickerkeep.env` in your user folder, as described in [poc/README.md](../poc/README.md). Then start both servers:

```powershell
npm run dev
```

Publishing, updating and deleting also need `OWNER_ID` in the settings file. The pack is made under that Telegram account, which must have sent `/start` to the bot. Every published pack is public to anyone with its link.

Open `http://localhost:5173`. The local server restarts by itself when its code changes. Without a settings file, only converting works, and without `OWNER_ID`, publishing, updating and deleting are refused.

## Log in with Telegram

Optional. Without these settings, the local server works without logging in. With them, importing and publishing need a log in. The `OWNER_ID` account is let in, and any account listed in `INVITED_IDS`, as numbers separated by commas. A refused account's number is printed in the terminal.

Each person can change only the packs they published, told apart by a mark in the pack's link. The owner can also change packs without one. Keep `SESSION_KEY` the same once people have published, or they can no longer change their packs.

1. In @BotFather, open its app, choose your bot and **Login Widget**, then **Switch to OpenID Connect Login**. Add `http://127.0.0.1:5173/api/callback` as a redirect URI. BotFather does not take `localhost`.
2. Add the Client ID and Client Secret it shows to your settings file, as `LOGIN_ID=` and `LOGIN_SECRET=`.
3. Add a `SESSION_KEY=` of 32 characters or more. This prints a random one:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

4. Add `APP_URL=http://127.0.0.1:5173` to the settings file.
5. Start the app with this, then open `http://127.0.0.1:5173`:

```powershell
npm run dev -- --host 127.0.0.1
```

## Online version

The online version is a plain website with no server. It converts, edits, downloads and saves packs, and leaves out importing and publishing.

```powershell
npm run build:site
```

The result is in `dist`. `render.yaml` holds the settings for hosting it on Render as a static site.

### With importing and publishing

The server can also run online, where it gives out the website too. It only starts there with log in set up.

1. On Render, create a **Web Service** from this repository, with these commands:

```bash
npm ci --include=dev && npm run build
```

```bash
npm start
```

2. Add these environment variables: `NODE_VERSION` as `24`, and `BOT_TOKEN`, `OWNER_ID`, `LOGIN_ID`, `LOGIN_SECRET` and `SESSION_KEY`, with `INVITED_IDS` if wanted. Use a new `SESSION_KEY`.
3. In @BotFather, add the service's address followed by `/api/callback` as another redirect URI.

Render gives the server its address. Set `APP_URL` only for your own domain.

Each account is limited to 600 reads and 10 changes a minute.

## Telegram tests

The script in `poc/` needs a test bot of your own. Its token is kept in a settings file outside the project folder. See [poc/README.md](../poc/README.md).
