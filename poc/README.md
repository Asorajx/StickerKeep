# Telegram proof of concept

A small script that tests how Telegram really handles sticker packs. It does not touch the website.

Every pack it makes is public to anyone with the link. `cleanup` deletes them.

## Set up

1. In Telegram, message @BotFather, send `/newbot` and follow the steps. Use a bot made only for testing.
2. Copy the settings file to a place outside this folder, so the token is not synced:

```powershell
Copy-Item poc\.env.example "$env:USERPROFILE\.stickerkeep.env"
```

```powershell
notepad "$env:USERPROFILE\.stickerkeep.env"
```

3. Paste the token after `BOT_TOKEN=` and save. Never share it.
4. Send `/start` to your new bot.
5. Find your ID, add it after `OWNER_ID=` and save:

```powershell
node --env-file="$env:USERPROFILE\.stickerkeep.env" poc/poc.ts who
```

## Run the tests

Run these in order. Keep the quotes around pack links, as PowerShell splits on the comma without them.

Every test sticker in `poc/assets` was made for this project. Use only these, or art you made yourself.

First, make one pack by hand in Telegram, to test copying from a pack the bot did not make. In @Stickers, send `/newpack` and add `poc/assets/blue.png` as a file.

Make three source packs:

```powershell
node --env-file="$env:USERPROFILE\.stickerkeep.env" poc/poc.ts seed --yes
```

Read packs. Use the three links just printed and your @Stickers link:

```powershell
node --env-file="$env:USERPROFILE\.stickerkeep.env" poc/poc.ts read "LINK_STILL" "LINK_VIDEO" "LINK_TGS" "LINK_STICKERS"
```

Publish a mixed pack, stopping part way to act as an interruption. `#1,2` picks sticker numbers, and a file path uploads a new sticker:

```powershell
node --env-file="$env:USERPROFILE\.stickerkeep.env" poc/poc.ts publish "LINK_STILL#1" "LINK_TGS#1" "LINK_VIDEO#1" "LINK_STICKERS#1" poc/assets/moving2.webm --stop-after=2 --yes
```

Run the same command again without `--stop-after=2`. It should carry on and add only the missing stickers.

Change the published pack (add, move, replace, remove, emoji, title):

```powershell
node --env-file="$env:USERPROFILE\.stickerkeep.env" poc/poc.ts manage --yes
```

Delete every test pack when you have finished:

```powershell
node --env-file="$env:USERPROFILE\.stickerkeep.env" poc/poc.ts cleanup --yes
```

`moving2.webm` was made by the StickerKeep converter from a drawn animated WebP.

Afterwards, check two things in Telegram:

1. Do all stickers play on your phone and computer?
2. Does the new pack appear when @Stickers lists your packs (for example after `/addsticker`)?

## Results

Each check is printed as `AS EXPECTED` or `DIFFERENT` and saved in `poc/results.json`. `DIFFERENT` is not always a fault. Some checks exist to find out what Telegram does.

## Status

Run against Telegram on 2026-12-13 with a test bot.

| Question | Result |
|---|---|
| Read packs by link, including one made in @Stickers | Works |
| Copy stickers from other packs by ID, without uploading | Works for still, TGS and video |
| Still, TGS and video in one pack | Works |
| Upload a converter-made WebM | Works |
| Continue after stopping part way | Works, carried on from 2 to 5 |
| Add, move, replace, remove, change emoji, rename | Works |
| Creating the same pack name twice | Refused |
| Adding a sticker already in the pack | **Adds a second copy**, so the app must block duplicates |
| `file_id` and `file_unique_id` of a copy | Both change, so they cannot match stickers across packs |
| Size, emoji and type of a copy | Kept. The @Stickers file was 46 bytes smaller after copying |
| Emoji read back | Only the first of two |
| New pack listed in @Stickers under the owner | Yes |
| All formats display correctly | Yes, checked by eye |

Not tested yet:

- Publishing for someone who has not sent `/start` (needs a second bot)
- Website login
- A connection lost in the middle of a request
- Keywords (Telegram offers no way to read them back)
- Packs near the 50 and 120 sticker limits

The tests in `tests/poc.test.ts` check the script's own logic against a stand-in, not Telegram.
