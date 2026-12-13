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
| `frontend/` | Code for the pages, including the converter |
| `backend/` | Local server, Telegram requests and pack publishing |
| `shared/` | Sticker limits, file type checks and pack links |
| `tests/` | Unit tests |
| `poc/` | Script and test stickers for trying Telegram's behaviour |
| `docs/` | Documentation |

## Pages

- `index.html` is the converter.
- `packs.html` imports Telegram packs. It needs the local server.
- `drop.html` is a temporary page that shows what the browser receives from a drag and drop. It is to be removed before release.

## Local server

The pack page reads Telegram through a server on your computer, which holds the bot token. It listens only on `127.0.0.1` and refuses requests from other websites.

Make a settings file named `.stickerkeep.env` in your user folder, as described in [poc/README.md](../poc/README.md). Then start both servers:

```powershell
npm run dev
```

Open `http://localhost:5173/packs.html`. The local server restarts by itself when its code changes. Without a settings file, only the converter works.

## Telegram tests

The script in `poc/` needs a test bot of your own. Its token is kept in a settings file outside the project folder. See [poc/README.md](../poc/README.md).
