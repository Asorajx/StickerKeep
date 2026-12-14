# Project 08 - StickerKeep

Duration: 12 - 14 December 2026

## 1. Overview

StickerKeep is a web app for making and collecting Telegram stickers.

It currently converts an animated WebP, GIF or WebM into a Telegram video sticker, and a still picture into a still sticker, in the browser. It can also import Telegram packs by link, assemble a new pack from their stickers and converted files on one page, and publish it through a bot. A published pack can be changed or deleted later.

### 1.1 Problem

A sticker saved as an animated WebP does not meet Telegram's rules for a video sticker, which need a WebM file within set limits. Adding stickers to packs through Telegram's sticker bot is also done one step at a time.

### 1.2 Solution

StickerKeep converts the file on the user's computer and checks it against Telegram's limits. The pack builder copies stickers that already exist on Telegram without converting them again, and publishes the pack through a bot.

### 1.3 Goals

- Convert animated stickers without losing transparency or timing
- Reuse existing Telegram stickers without processing them again
- Build and publish a pack in one place
- Keep media processing in the browser
- Keep the interface small and familiar

### 1.4 Key Features

| Feature | Description |
|---|---|
| Browser Conversion | An animated WebP, GIF or WebM becomes a VP9 WebM video sticker on the user's computer, without sound. |
| Telegram Limits | One side is 512 pixels, up to 30 frames per second, 3 seconds and 256 KB, with no sound. |
| Drag and Drop | Several files are chosen or dragged onto the page and converted one after another. A file that fails is named, and the rest carry on. |
| Selecting Stickers | Ctrl + click, dragging a box with the mouse or Select all picks several stickers, and one button adds them to the pack. Another deletes the selected files, asking first. Selected stickers are outlined and ticked, and those in the pack are labelled. |
| Sticker Library | Each converted file is kept in this browser and listed again when the page is opened, until it is deleted. |
| Local Drafts | Save draft keeps a pack in this browser, with its name, order, emojis and your converted files. My packs swaps the pack box for the list, to open, delete or start a new pack. The last open draft returns with the page. Publishing or updating a draft saves it again. Clearing browser data may remove drafts. |
| Long Animations | An animation over 3 seconds is either trimmed to a chosen 3 seconds or sped up to fit, with a preview. |
| Editor | A saved file is moved, zoomed, has its see-through margins removed so the picture fills the sticker, is cut to a square, rounded, circle, heart or star shape, or trimmed, and applied over the old one or downloaded. Drafts keep their own copy. |
| Editing Pack Stickers | A video or still sticker from an imported pack is copied to your sticker library and opened in the editor. The original pack stays as it is. |
| Still Stickers | A PNG, JPEG, WebP or one-frame GIF picture is resized and saved as a WebP of up to 512 KB. |
| Transparency | See-through and soft edges are kept. |
| Pack Import | Stickers from Telegram packs are previewed after pasting a link. A small sticker rocks while each one loads, and its emoji shows if it cannot. |
| Pack Builder | Stickers from several packs and converted files are picked, reordered and given emojis. |
| Emoji Picker | Clicking a sticker's emoji box shows common emojis to pick from. Typing still works. |
| Publishing | The pack is made on Telegram, showing its progress on a bar and then its link, which is made from the pack name. |
| Published Packs | Published packs are listed in My packs, apart from local drafts. Importing the link of your own pack asks whether to edit it or import its stickers, and lists it again if it was missing. Editing reads the pack from Telegram, shows its link and keeps it when Update pack is pressed; Stop editing and Copy to new pack leave it unchanged. Delete removes it after asking every time. The server checks that the pack is yours before any change. |
| Mascot | Keepi, a sticker with two eyes, waits in the pack box and reacts to what happens. A still copy is the logo and browser tab icon. It does not move when the system asks for less motion. |
| Log In | With log in set up, importing and publishing need a Telegram account that is the owner's or invited. |
| Screen Sizes | A wide window has the stickers and pack beside an editor that stays in view. A tablet slides the editor in from the side, and a phone shows it full screen and keeps Publish and Save draft at the bottom. The drop box shrinks to a button once there are stickers. |
| Themes | A cartoon style with light and dark themes. They follow the system until one is picked, which the browser remembers. Motion is reduced when the system asks for it. |
| Settings | Picks one of four colour sets, Manga Pop, Midnight Neon, Soft Kawaii or Monochrome, and turns the delete questions for files and drafts off or back on. Both are remembered in this browser. |

## 2. Scope

The current implementation does not provide:

- Changing packs that another bot or account made
- Saving a new pack without pressing Save draft
- A moving preview of TGS stickers, which are shown as a still picture
- Accounts that were not invited
- Video files other than WebM as input
- Undoing a saved edit
- Browsers other than Chrome and Edge

## 3. Requirements

### 3.1 Functional Requirements

| ID | Requirement |
|---|---|
| FR-01 | Accept WebP, PNG, JPEG, GIF and WebM files, chosen or dropped, judged by their contents and not their names. |
| FR-02 | Produce a WebM video sticker from an animation, or a WebP still sticker from a picture, within Telegram's limits. |
| FR-03 | Lower the quality until the sticker fits the file size limit, and say so when it cannot. |
| FR-04 | For animations longer than 3 seconds, offer to trim or speed them up, or skip the file. |
| FR-05 | List each converted sticker for picking, and offer it as a download in the editor. |
| FR-06 | Import a Telegram pack from its link and preview its stickers. |
| FR-07 | Pick up to 120 stickers from imported packs and converted files, never the same one twice. |
| FR-08 | Reorder and remove picked stickers, set their emojis and name the pack. |
| FR-09 | Publish the pack to Telegram, show progress and give its link. |
| FR-10 | Carry on a stopped publish without adding a sticker twice. |
| FR-11 | Save drafts in the browser, then list, open and delete them, asking before anything unsaved or saved is lost. The question before deleting can be turned off, and back on in the settings. |
| FR-12 | Keep each converted file until it is deleted, asking first. Packs that use it keep their own copy. |
| FR-13 | Select several stickers and add them at once, skipping those already in the pack. |
| FR-14 | Move, zoom, trim, remove the empty margins of or cut a saved file to a preset shape, with a preview, and save it over the old one. |
| FR-15 | List published packs, and list one again when its owner imports its link. |
| FR-16 | Update a published pack's stickers, order, emojis and name, sending only what is new. |
| FR-17 | Delete a published pack from Telegram, asking first. |
| FR-18 | Log in and out with Telegram, when log in is set up. |
| FR-19 | Copy a video or still sticker from an imported pack and edit it. |

### 3.2 Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Privacy | Files are converted in the browser, with no uploads or tracking. Converted files and local drafts stay in this browser until deleted, and the original files are not kept. |
| NFR-02 | Security | The pages load only their own files, enforced by a Content Security Policy. |
| NFR-03 | Security | Files over 10 MB are refused, as are animations over 2048 pixels or 300 frames and pictures over 8192 pixels. |
| NFR-04 | Security | The bot token is never part of the browser code or the project folder. |
| NFR-05 | Compatibility | Runs on recent desktop Chrome and Edge, with layouts for tablet and phone sizes. |
| NFR-06 | Security | The local server listens only on the user's computer and refuses requests from other websites. |
| NFR-07 | Security | Previews are limited in size, and their type is read from the file itself. |
| NFR-08 | Security | Publishing, updating and deleting are accepted only from the app's own page. The server checks every sticker again, and the owner comes from its settings. |
| NFR-09 | Security | Only packs made by the server's own bot can be updated or deleted. |
| NFR-10 | Security | With log in set up, everything that uses the bot needs a signed session, given only to the owner's and invited Telegram accounts. |
| NFR-11 | Security | With log in set up, each person can update or delete only the packs they published. |
| NFR-12 | Security | An online server starts only with log in set up, and limits how often each account can ask. |

## 4. Setup & Design

### 4.1 Technology Stack

| Technology | Purpose |
|---|---|
| TypeScript | Logic and type safety |
| Vite | Development server and production build |
| WebCodecs | Reading image frames and encoding video |
| Mediabunny | Writing WebM with transparency |
| Sakuga VFX | Animated text boxes, theme switch, drop box and progress bar |
| Node.js | The server, run on your computer or online |
| Render | Hosting the online version |
| Telegram Bot API | Reading and publishing sticker packs |
| Vitest | Unit tests |

### 4.2 System Architecture

- The frontend reads the file, resizes each frame and encodes the sticker in the browser.
- Online, the server also gives out the website. Anyone can convert and edit, and everything that uses the bot needs a log in.
- The website can also be built alone, without the Telegram features, so it has no server or secrets.
- The server in the backend folder holds the bot token. It reads packs from Telegram and passes previews to the page, which never sees the token or Telegram's file addresses.
- The page sends the pack's name and stickers to the server, which publishes them and reports each step. An update reads what the pack holds, then removes, adds and reorders until it matches. A sticker from a pack is sent as a reference and looked up again, and your own file is sent as it is.
- Code that both sides use, such as the sticker limits, lives in a shared folder.

### 4.3 Design Decisions

- Conversion runs in the browser, so no media server is needed for it.
- The browser's own video encoder cannot keep transparency, so Mediabunny encodes it separately.
- Frames are placed on a 30 per second grid, so faster animations keep their length.
- Sticker sides are rounded to even numbers, because an odd side stopped transparent encoding from finishing.
- The page reaches the server through the development server, so it still loads only from its own address.
- The style is plain CSS, with thin edges and separate surface colours. The main actions are filled and sit on a solid shadow, and they burst when pressed. The text boxes, theme switch, drop box and progress bar are drawn, animated controls from an open source library. Its styles are added in a way the security policy allows, and its shared code is included once.
- Converting and pack building share one page, so your own files and Telegram stickers go into the same pack.
- No interface framework is used, as the app is small.
- The link is made from the pack name, with a number added when that link is taken. Telegram requires it to end with the bot's username.
- A stopped publish keeps its link until the page is closed, so pressing Publish again carries on. After a pack is published, the button updates it.
- One pack is published, updated or deleted at a time.
- An update adds new stickers and keeps the ones already there, so the link and unchanged stickers stay.
- The pack builder uses a bot, because only a bot can publish packs from a web app without holding a user's account session.

### 4.4 Installation & Usage

Run `npm install`, then `npm run dev` to start the app. See [DEVELOPMENT.md](DEVELOPMENT.md) for all commands.

## 5. Methodology

StickerKeep is built in small stages. Uncertain parts are proven with a small test before the app is built around them: first the browser conversion, then Telegram's pack behaviour.

## 6. Testing & Findings

StickerKeep has 57 unit tests, all passing. They cover resizing, frame timing, trimming, moving and zooming, finding margins, file type checks, pack link reading, the local server, the pack builder rules, the publishing, updating and deleting steps, logging in, keeping people's packs apart, the online server's files and limits, and the mascot's mood rules. The server and publishing tests use a stand-in for Telegram.

The converter was also checked by hand. An animated sticker of 36 frames and 2.25 seconds went from 311 KB at 240 x 240 to 150 KB at 512 x 512 in about a second, and the browser-made sticker played in Telegram.

A test script was run against Telegram with a test bot:

| Behaviour | Result |
|---|---|
| Copying stickers from other packs without uploading them | Works |
| Still, TGS and video stickers in one pack | Works |
| Carrying on after publishing stops part way | Works |
| Adding, moving, replacing and removing stickers | Works |
| Adding a sticker that is already in the pack | A second copy is added |
| File IDs of a copied sticker | Both change |
| Emoji read from an existing sticker | Only the first |

Publishing from the page was checked with a stand-in for Telegram, including a failure part way and a second try, and a pack was then published to real Telegram.

Updating and deleting from the page were checked with a stand-in for Telegram, and managing a published pack was then tried on real Telegram. Logging in with Telegram was also tried by hand. The server was then put online on Render, where logging in, importing, publishing, updating and deleting were tried by hand.

## 7. Limitations & Risks

- Telegram's rules and bot behaviour can change without this project changing.
- A detailed animation can lose noticeable colour to fit 256 KB, and a small original looks soft when enlarged to 512 pixels.
- Only see-through margins are removed, not plain white or coloured ones.
- Dragging from another website depends on it handing over the file. A drop that holds only a link is refused.
- The emoji picker holds common emojis only and cannot be searched.
- The sticker library, local drafts and the On Telegram list are kept in this browser, which can clear them, such as when its site data is removed.
- A published pack is only remembered as such after a reload if a draft was saved. Otherwise it is opened again from the On Telegram list.
- Update removes anything in the Telegram pack that is not in the list on screen. Removing only the extra emojis of a sticker with several is not sent, as Telegram reports only the first.
- A stopped update leaves the pack part changed until Update pack is pressed again. A stopped publish carries on only while the page is open and the pack is unchanged, and otherwise the unfinished pack stays on Telegram.
- A sticker can end up in a pack twice, as a copy from another pack has its own id, or after a very late reply from Telegram.
- A saved sticker's preview is found by its place in its pack, so it can show the wrong picture if that pack changed. The right sticker is still published.

## 8. Challenges

| Challenge | How it was handled |
|---|---|
| The browser's video encoder refused to keep transparency. | Mediabunny encodes the transparency with a second encoder. |
| Some wide and tall animations never finished converting. | Both sides are now rounded to even numbers. |
| Telegram rejected a request that had an empty body. | A body is only sent when there is something in it. |
| Telegram accepted the same sticker twice. | The pack builder will block duplicates itself. |
| Online, some previews in a large pack stayed blank, as connections to Telegram timed out when all were opened at once. | The server fetches six at a time and tries a failed one again. |

## 9. Future Improvements

- **Stickers**
  - Moving previews of TGS stickers.
  - Every emoji in the picker, with search.
- **Opening to everyone**
  - Security review.
  - Privacy page, a way to report and remove packs, and blocking accounts.
