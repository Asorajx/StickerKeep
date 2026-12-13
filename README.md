# StickerKeep

StickerKeep turns moving stickers, GIFs, short videos and still pictures into Telegram stickers, in your browser.

It is being built into a sticker studio that brings stickers from several sources together and publishes them as your own Telegram pack. On one page, it assembles a pack from the stickers in Telegram packs you import by link and from your own files, then publishes it as a new pack. A published pack can be changed or deleted later.

## Features

- Converts an animated WebP, GIF or WebM to a video sticker that meets Telegram's limits
- Keeps transparency and frame timing
- Trims or speeds up animations longer than 3 seconds
- Edits your files by moving, zooming, trimming, removing empty margins or cutting them to a shape, and downloads them
- Resizes a PNG, JPEG, WebP or one-frame GIF picture into a still sticker
- Takes several files at once, chosen or dragged onto the page
- Converts on your computer, without uploading the file
- Imports Telegram packs by link and previews their stickers, using a local server and your own bot
- Picks stickers from several packs and your own files, reorders them and sets their emojis from a built-in picker
- Keeps your converted files in your browser until you delete them
- Adds several stickers at once, with Ctrl + click, a selection box or Select all
- Saves packs in your browser when you press Save, and lists them to open or delete
- Publishes the pack to Telegram through your bot, and carries on if publishing stops part way
- Changes the stickers, order, emojis and name of a pack you published, or deletes it from Telegram
- Has a mascot, Keepi, who reacts as you import, convert and pick stickers
- Has a cartoon style, with light and dark themes that follow your system until you pick one

## Online version

The website version converts, edits, downloads and saves packs in your browser. Importing and publishing need the app running on your own computer.

## Running from source

You'll need Node.js 24, npm, and a recent Chrome or Edge. Open a terminal in the project folder, then install the dependencies and start the app:

```bash
npm install
npm run dev
```

Importing and publishing need your own Telegram bot. See [Development](docs/DEVELOPMENT.md#local-server).

StickerKeep is built with TypeScript, Vite and Mediabunny. The animated text boxes come from [Sakuga VFX](https://github.com/finktheartist/sakuga-vfx) (MIT). Their licences are in [assets/licenses](assets/licenses/THIRD_PARTY_LICENSES.txt).

## Documentation

- [Development](docs/DEVELOPMENT.md)
- [Telegram tests](poc/README.md)
- [Project report](docs/P08-stickerkeep.md)
