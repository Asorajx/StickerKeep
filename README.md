<img src="assets/icons/keepi-favicon.svg" alt="" width="64">

# StickerKeep

StickerKeep is a web app for making Telegram stickers and packs. It turns moving stickers, GIFs, short videos and still pictures into Telegram stickers in your browser, and brings them together with stickers from other packs to publish as your own.

![The StickerKeep page](docs/images/stickerkeep.png)

## Features

- Converts animated WebP, GIF and WebM files to video stickers, and pictures to still stickers, without uploading them
- Keeps transparency and frame timing, and trims or speeds up animations longer than 3 seconds
- An editor that moves, zooms, trims, removes empty margins and cuts to shapes
- Imports Telegram packs by link, to pick stickers from several packs and your own files
- Publishes the pack to Telegram, and lets you update or delete it later
- Keeps your converted files and local drafts in your browser
- A mascot, Keepi, with light and dark themes and four colour sets

## Live demo

Use StickerKeep in your browser at [stickerkeep.onrender.com](https://stickerkeep.onrender.com/). The first visit can take a minute while the free server wakes.

Anyone can convert, edit, download and save stickers. Importing and publishing need a Telegram log in, open only to the owner and invited accounts.

## Running from source

You'll need Node.js 24, npm, and a recent Chrome or Edge. Open a terminal in the project folder, then install the dependencies and start the app:

```bash
npm install
npm run dev
```

Importing and publishing also need your own Telegram bot. See [Development](docs/DEVELOPMENT.md#local-server).

StickerKeep is built with TypeScript, Vite, Node.js and Mediabunny. The animated controls come from [Sakuga VFX](https://github.com/finktheartist/sakuga-vfx) (MIT). Their licences are in [assets/licenses](assets/licenses/THIRD_PARTY_LICENSES.txt).

## Documentation

- [Development](docs/DEVELOPMENT.md)
- [Telegram tests](poc/README.md)
- [Project report](docs/P08-stickerkeep.md)

## Feedback

Report a bug or suggest a feature on [GitHub Issues](https://github.com/Asorajx/StickerKeep/issues).

## Not affiliated with Telegram

StickerKeep is an independent project. It isn't affiliated with, endorsed by or sponsored by Telegram. Only publish stickers you have the right to share.
