/* Telegram sticker pack tests. See poc/README.md for the commands. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { detectFormat, packName, parseSelection } from '../backend/lib.ts';
import { getSet, inputSticker, publishPack, readUntil, type Item } from '../backend/publish.ts';
import { createApi, type Sticker, type StickerSet, type Upload } from '../backend/telegram.ts';


/* =========================
   Setup
   ========================= */

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const statePath = here('state.json');
const resultsPath = here('results.json');

const [command, ...args] = process.argv.slice(2);
const confirmed = args.includes('--yes');
const stopAfter = Number(args.find((arg) => arg.startsWith('--stop-after='))?.split('=')[1] ?? Infinity);
const inputs = args.filter((arg) => !arg.startsWith('--'));

interface SavedPack {
  key: string;
  name: string;
  title: string;
}

const readJson = <T>(path: string, fallback: T): T => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback);
const state = readJson<SavedPack[]>(statePath, []);
const saveState = () => writeFileSync(statePath, JSON.stringify(state, null, 2));

function save(entry: object) {
  const results = readJson<object[]>(resultsPath, []);

  results.push({ time: new Date().toISOString(), ...entry });
  writeFileSync(resultsPath, JSON.stringify(results, null, 2));
}

/* Every observation is kept, so the notes are written from what really happened. */
function record(step: string, expected: unknown, actual: unknown) {
  const ok = JSON.stringify(expected) === JSON.stringify(actual);

  save({ step, expected, actual, ok });
  console.log(`${ok ? 'AS EXPECTED' : 'DIFFERENT  '}  ${step}: ${JSON.stringify(actual)}`);
}

/* A refusal is a result too, so it is written down and the next step still runs. */
async function attempt(step: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    record(step, 'no error', (error as Error).message);
  }
}

function requireConfirmation(action: string) {
  if (!confirmed) {
    throw new Error(`This will ${action}. Run it again with --yes to go ahead.`);
  }
}

const token = process.env.BOT_TOKEN;

if (!token) {
  console.error('BOT_TOKEN is not set. See poc/README.md.');
  process.exit(1);
}

if (!/^\d+:[\w-]{30,}$/.test(token)) {
  console.error('BOT_TOKEN does not look like a token. It should be numbers, a colon, then a long code, with nothing else.');
  process.exit(1);
}

const api = createApi(token);
const owner = () => {
  const id = Number(process.env.OWNER_ID);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('OWNER_ID is not set. Run the "who" command first.');
  }

  return id;
};

const formatOf = (sticker: Sticker) => (sticker.is_video ? 'video' : sticker.is_animated ? 'animated' : 'static');
const ids = (set: StickerSet) => set.stickers.map((sticker) => sticker.file_unique_id);


/* =========================
   Stickers
   ========================= */

function fileItem(path: string, emoji: string[]): Item {
  const bytes = new Uint8Array(readFileSync(path));
  const format = detectFormat(bytes);

  if (!format) {
    throw new Error(`${path} is not a still PNG or WebP, a TGS or a WebM file.`);
  }

  return { format, emoji, bytes };
}

/* Turns "link#1,2" and file paths into the stickers to publish, in the order given. */
async function collect(entries: string[]) {
  const items: Item[] = [];
  const sources: (Sticker | null)[] = [];

  for (const entry of entries) {
    if (existsSync(entry)) {
      /* Two emoji are sent on purpose, to see how many can be read back. */
      items.push(fileItem(entry, ['⭐', '🎉']));
      sources.push(null);
      continue;
    }

    const selection = parseSelection(entry);

    if (!selection) {
      throw new Error(`${entry} is not a file or a pack link followed by #numbers.`);
    }

    const set = await api<StickerSet>('getStickerSet', { name: selection.name });

    for (const pick of selection.picks) {
      const sticker = set.stickers[pick - 1];

      if (!sticker) {
        throw new Error(`${selection.name} has no sticker number ${pick}.`);
      }

      items.push({ format: formatOf(sticker), emoji: [sticker.emoji ?? '⭐'], fileId: sticker.file_id });
      sources.push(sticker);
    }
  }

  return { items, sources };
}


/* =========================
   Commands
   ========================= */

async function who() {
  const bot = await api<{ username: string }>('getMe');
  const updates = await api<{ message?: { from: { id: number; first_name: string } } }[]>('getUpdates');
  const people = new Map(updates.flatMap((update) => (update.message ? [[update.message.from.id, update.message.from.first_name]] : [])));

  console.log(`Bot: @${bot.username}`);

  for (const [id, name] of people) {
    console.log(`${name}: OWNER_ID=${id}`);
  }

  if (!people.size) {
    console.log('No messages found. Send /start to the bot, then run this again.');
  }
}

async function read() {
  const seen = new Map<string, string>();

  for (const entry of inputs) {
    const name = parseSelection(`${entry.split('#')[0]}#1`)?.name;

    if (!name) {
      throw new Error(`${entry} is not a pack link.`);
    }

    const set = await api<StickerSet>('getStickerSet', { name });
    console.log(`\n${set.title} (${set.name})`);

    set.stickers.forEach((sticker, index) => {
      const place = `${set.name}#${index + 1}`;
      const copy = seen.get(sticker.file_unique_id);

      console.log(`${index + 1}. ${formatOf(sticker)} ${sticker.width}x${sticker.height} ${sticker.emoji ?? ''}${copy ? `  same file as ${copy}` : ''}`);
      seen.set(sticker.file_unique_id, place);
    });

    record(`read ${set.name}`, true, set.stickers.length > 0);
  }
}

/* Source packs of original stickers, one format each, so one refusal does not stop the others. */
async function seed() {
  requireConfirmation('create three public test packs under your account');

  for (const [title, file] of [['Source still', 'red.png'], ['Source video', 'moving.webm'], ['Source TGS', 'moving.tgs']]) {
    await attempt(title, () => publish([here(`assets/${file}`)], title));
  }
}

async function publish(entries: string[], title: string) {
  requireConfirmation('create a public sticker pack under your account');

  const bot = await api<{ username: string }>('getMe');
  const { items, sources } = await collect(entries);

  if (!items.length) {
    throw new Error('Give at least one sticker.');
  }

  /* The name is saved before anything is sent, so a rerun continues the same pack. */
  const key = JSON.stringify([title, entries]);
  let saved = state.find((pack) => pack.key === key);

  if (!saved) {
    saved = { key, name: packName(bot.username, Date.now().toString(36)), title };
    state.push(saved);
    saveState();
  }

  const { set, resumedAt, slowReads } = await publishPack(api, { name: saved.name, title, owner: owner(), items }, stopAfter);
  const wanted = Math.min(items.length, stopAfter);

  record(`${title}: stickers in pack (started with ${resumedAt}, extra reads ${slowReads})`, wanted, set.stickers.length);
  record(`${title}: formats in order`, items.slice(0, wanted).map((item) => item.format), set.stickers.map(formatOf));

  /* The whole records are kept, to compare any detail later. */
  save({ step: `${title}: full records`, sources, copies: set.stickers });

  set.stickers.forEach((sticker, index) => {
    const source = sources[index];

    if (source) {
      record(`${title} #${index + 1}: file_unique_id kept`, source.file_unique_id, sticker.file_unique_id);
      record(`${title} #${index + 1}: file_id kept`, source.file_id, sticker.file_id);
      record(
        `${title} #${index + 1}: details kept`,
        [source.type, source.width, source.height, source.emoji, source.file_size],
        [sticker.type, sticker.width, sticker.height, sticker.emoji, sticker.file_size],
      );
    } else {
      record(`${title} #${index + 1}: emoji read back (two were sent)`, items[index].emoji[0], sticker.emoji);
    }
  });

  console.log(`\nhttps://t.me/addstickers/${set.name}`);
}

/* Changes the last published pack in every way, checking the order after each step. */
async function manage() {
  requireConfirmation('change the last published test pack');

  const saved = state.at(-1);

  if (!saved) {
    throw new Error('Publish a pack first.');
  }

  const name = saved.name;
  const user_id = owner();
  const read = async (ready: (set: StickerSet) => boolean = () => true) => (await readUntil(api, name, ready)).set;
  let set = await read();
  const start = set.stickers.length;

  if (start < 3) {
    throw new Error('Use a pack with at least 3 stickers.');
  }

  await attempt('creating the same pack name again', async () => {
    const sticker = { sticker: set.stickers[0].file_id, format: formatOf(set.stickers[0]), emoji_list: ['⭐'] };
    await api('createNewStickerSet', { user_id, name, title: saved.title, stickers: [sticker] });
    record('creating the same pack name again', 'refused', 'accepted');
  });

  await attempt('adding a sticker already in the pack', async () => {
    const first = set.stickers[0];
    await api('addStickerToSet', { user_id, name, sticker: { sticker: first.file_id, format: formatOf(first), emoji_list: ['⭐'] } });
    /* Wait first, so a late update is not mistaken for no change. */
    await new Promise((resolve) => setTimeout(resolve, 5000));
    set = await read();
    record('adding a sticker already in the pack leaves the count', start, set.stickers.length);
  });

  await attempt('adding a new sticker', async () => {
    set = await read();
    const before = set.stickers.length;
    const files: Upload[] = [];
    const green = inputSticker(fileItem(here('assets/green.png'), ['🟢']), 'file', files);
    await api('addStickerToSet', { user_id, name, sticker: green }, files);
    set = await read((found) => found.stickers.length === before + 1);
    record('adding a new sticker', before + 1, set.stickers.length);
  });

  await attempt('moving the last sticker to the front', async () => {
    const last = set.stickers.at(-1)!;
    await api('setStickerPositionInSet', { sticker: last.file_id, position: 0 });
    set = await read((found) => found.stickers[0].file_unique_id === last.file_unique_id);
    record('moving the last sticker to the front', last.file_unique_id, ids(set)[0]);
  });

  await attempt('replacing the second sticker', async () => {
    const old = set.stickers[1];
    const before = set.stickers.length;
    const files: Upload[] = [];
    const yellow = inputSticker(fileItem(here('assets/yellow.png'), ['🟡']), 'file', files);
    await api('replaceStickerInSet', { user_id, name, old_sticker: old.file_id, sticker: yellow }, files);
    set = await read((found) => !ids(found).includes(old.file_unique_id));
    record('replacing the second sticker keeps the count', before, set.stickers.length);
    record('the replacement takes the same place', '🟡', set.stickers[1].emoji);
  });

  await attempt('removing the last sticker', async () => {
    const removed = set.stickers.at(-1)!;
    const before = set.stickers.length;
    await api('deleteStickerFromSet', { sticker: removed.file_id });
    set = await read((found) => !ids(found).includes(removed.file_unique_id));
    record('removing the last sticker', before - 1, set.stickers.length);
  });

  await attempt('changing emoji', async () => {
    await api('setStickerEmojiList', { sticker: set.stickers[0].file_id, emoji_list: ['🔵', '🟣'] });
    set = await read((found) => found.stickers[0].emoji === '🔵');
    record('changing emoji', '🔵', set.stickers[0].emoji);
  });

  await attempt('renaming the pack', async () => {
    await api('setStickerSetTitle', { name, title: `${saved.title} renamed` });
    set = await read((found) => found.title !== saved.title);
    record('renaming the pack', `${saved.title} renamed`, set.title);
  });
}

async function cleanup() {
  requireConfirmation(`permanently delete ${state.length} test packs`);

  for (const pack of [...state]) {
    if (await getSet(api, pack.name)) {
      await api('deleteStickerSet', { name: pack.name });
      console.log(`Deleted ${pack.name}`);
    }

    state.splice(state.indexOf(pack), 1);
    saveState();
  }
}

const commands: Record<string, () => Promise<void>> = {
  who,
  read,
  seed,
  publish: () => publish(inputs, 'StickerKeep test'),
  manage,
  cleanup,
};

const run = commands[command];

if (!run) {
  throw new Error(`Commands: ${Object.keys(commands).join(', ')}`);
}

try {
  await run();
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
