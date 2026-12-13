# StickerKeep

StickerKeep turns animated WebP stickers into Telegram video stickers, in your browser.

It is being built into a sticker studio that brings stickers from several sources together and publishes them as your own Telegram pack. Today it assembles a pack, on one page, from the stickers in Telegram packs you import by link and from your own files, which it converts one at a time.

## Features

- Converts an animated WebP to a WebM video sticker that meets Telegram's limits
- Keeps transparency and frame timing
- Shows the original beside the sticker on light and dark backgrounds
- Converts on your computer, without uploading the file
- Imports Telegram packs by link and previews their stickers, using a local server and your own bot
- Picks stickers from several packs and your own files, reorders them and sets their emojis
- Has a mascot, Keepi, who reacts as you import, convert and pick stickers
- Has a cartoon style, with light and dark themes that follow your system until you pick one

## Running from source

You'll need Node.js 24, npm, and a recent Chrome or Edge. Open a terminal in the project folder, then install the dependencies and start the app:

```bash
npm install
npm run dev
```

StickerKeep is built with TypeScript, Vite and Mediabunny. The animated buttons and text boxes come from [Sakuga VFX](https://github.com/finktheartist/sakuga-vfx) (MIT). Their licences are in [assets/licenses](assets/licenses/THIRD_PARTY_LICENSES.txt).

## Documentation

- [Development](docs/DEVELOPMENT.md)
- [Telegram tests](poc/README.md)
- [Project report](docs/P08-stickerkeep.md)
