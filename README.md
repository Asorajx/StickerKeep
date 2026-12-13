# StickerKeep

StickerKeep turns animated WebP stickers into Telegram video stickers, in your browser.

It is being built into a sticker studio that brings stickers from several sources together and publishes them as your own Telegram pack. Today it converts one sticker at a time, and lets you assemble a pack from the stickers in Telegram packs you import by link.

## Features

- Converts an animated WebP to a WebM video sticker that meets Telegram's limits
- Keeps transparency and frame timing
- Shows the original beside the sticker on light and dark backgrounds
- Converts on your computer, without uploading the file
- Imports Telegram packs by link and previews their stickers, using a local server and your own bot
- Picks stickers from several packs, reorders them and sets their emojis

## Running from source

You'll need Node.js 24, npm, and a recent Chrome or Edge. Open a terminal in the project folder, then install the dependencies and start the app:

```bash
npm install
npm run dev
```

StickerKeep is built with TypeScript, Vite and Mediabunny.

## Documentation

- [Development](docs/DEVELOPMENT.md)
- [Telegram tests](poc/README.md)
- [Project report](docs/P08-stickerkeep.md)
