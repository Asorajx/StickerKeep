import { MAX_TITLE, parsePackName, type PackInfo } from '../shared/pack';
import { button, NOT_RUNNING, picked, render } from './builder';
import { ask } from './dialog';
import { add, describeSaved, fingerprint, parseEmojis, pickSaved, readSaved, toSaved, type SavedPack } from './draft';
import { sparkle } from './effects';
import { keepi } from './mascot/app';
import { readPack } from './packs';
import { store } from './storage';
import './vendor/sakuga-input.js';

const title = document.querySelector<HTMLElement & { value: string }>('#title')!;
const saveButton = document.querySelector<HTMLButtonElement>('#save-pack')!;
const status = document.querySelector<HTMLParagraphElement>('#publish-status')!;
const packView = document.querySelector<HTMLDivElement>('#pack-view')!;
const savedView = document.querySelector<HTMLDivElement>('#saved-view')!;
const showButton = document.querySelector<HTMLButtonElement>('#show-saved')!;
const backButton = document.querySelector<HTMLButtonElement>('#back')!;
const list = document.querySelector<HTMLUListElement>('#saved-list')!;
const publishButton = document.querySelector<HTMLButtonElement>('#publish')!;
const editingNote = document.querySelector<HTMLDivElement>('#editing-note')!;
const packLink = document.querySelector<HTMLAnchorElement>('#pack-link')!;
const publishedList = document.querySelector<HTMLUListElement>('#published-list')!;
const savedStatus = document.querySelector<HTMLParagraphElement>('#saved-status')!;

interface Entry {
  id: string;
  savedAt: number;
  pack: SavedPack;
}

/* The saved copy of the pack on screen: its id, and what it held. Both are empty for a new pack. */
let current = '';
let kept = '';

/* The Telegram pack that the pack on screen updates. Empty until it is published. */
export let published = '';

interface Published {
  name: string;
  title: string;
}

/* A published pack with every sticker removed still counts as a change. */
const unsaved = () => Boolean(picked.length || published) && fingerprint(title.value, picked) !== kept;


/* =========================
   Storage
   ========================= */

/* The newest first. Copies that cannot be read are left out. */
async function readAll() {
  const [ids, records] = await Promise.all([store('packs', 'readonly', (packs) => packs.getAllKeys()), store('packs', 'readonly', (packs) => packs.getAll())]);

  return ids
    .flatMap((id, index): Entry[] => {
      const pack = readSaved(records[index]);

      return pack ? [{ id: String(id), savedAt: records[index].savedAt ?? 0, pack }] : [];
    })
    .sort((a, b) => b.savedAt - a.savedAt);
}

/* Which pack was open is remembered, so it comes back. Storage can be blocked, and then the newest one does. */
function remember(id: string) {
  try {
    localStorage.setItem('pack', id);
  } catch {}
}

function remembered() {
  try {
    return localStorage.getItem('pack');
  } catch {
    return null;
  }
}

/* The published packs are listed by link and title. Telegram holds the rest. */
function readList(): Published[] {
  try {
    const list: Published[] = JSON.parse(localStorage.getItem('published') ?? '[]');

    return list.filter(({ name, title }) => parsePackName(name) === name && typeof title === 'string');
  } catch {
    return [];
  }
}

function writeList(packs: Published[]) {
  try {
    localStorage.setItem('published', JSON.stringify(packs));
  } catch {}
}

/* The newest first, each once. */
export const listPack = (name: string, title: string) => writeList([{ name, title }, ...readList().filter((pack) => pack.name !== name)]);


/* =========================
   The Pack on Screen
   ========================= */

function target(name: string) {
  published = name;
  publishButton.textContent = name ? 'Update pack' : 'Publish';
  editingNote.hidden = !name;
  packLink.textContent = name && `t.me/addstickers/${name}`;
  packLink.href = `https://t.me/addstickers/${name}`;
}

function say(message: string, error = false) {
  status.textContent = message;
  status.classList.toggle('error', error);
}

/* The right side shows either the pack or the saved ones. */
function show(view: HTMLElement) {
  packView.hidden = view !== packView;
  savedView.hidden = view !== savedView;
}

/* Puts a saved pack on screen, or an empty one. */
function load(id: string, pack?: SavedPack) {
  /* The old rows are removed first, so none is reused with another pack's emojis. */
  picked.length = 0;
  render();
  title.value = pack?.title ?? '';

  for (const sticker of pack?.stickers ?? []) {
    /* shortcut: a pack sticker's preview is found by its place, so it can be wrong if that pack changed; publishing goes by id. */
    add(picked, sticker.file ? { ...sticker, source: URL.createObjectURL(sticker.file) } : { ...sticker });
  }

  render();
  target(pack?.published ?? '');
  current = id;
  kept = pack ? fingerprint(pack.title, pack.stickers) : '';
  say('');
  show(packView);
}

async function write(id: string) {
  const pack = toSaved(title.value, picked, published);

  await store('packs', 'readwrite', (packs) => packs.put({ ...pack, savedAt: Date.now() }, id));
  current = id;
  kept = fingerprint(pack.title, pack.stickers);
  remember(id);
}

async function save() {
  try {
    await write(current || crypto.randomUUID());
  } catch {
    keepi.react('confused');
    return say('The draft could not be saved.', true);
  }

  say('Draft saved.');
  sparkle(saveButton);
  keepi.react('happy');
}

/* The pack on screen is now on Telegram, with these ids in this order. */
export async function keep(name: string, ids: string[]) {
  picked.forEach((sticker, index) => {
    /* Without one id for each sticker, they are all sent again next time. */
    sticker.remote = ids.length === picked.length ? ids[index] : undefined;

    if (sticker.pack === name) {
      sticker.position = index;
    }
  });
  target(name);
  listPack(name, title.value.trim().slice(0, MAX_TITLE));
  /* What is now on Telegram is not lost by leaving it. */
  kept = fingerprint(title.value, picked);

  /* A draft remembers where it went. */
  if (current) {
    await write(current).catch(() => say('The draft could not be saved.', true));
  }
}


/* =========================
   My Packs
   ========================= */

/* Another pack replaces the one on screen, so unsaved changes are asked about first. */
async function open(id: string, pack?: SavedPack) {
  const go = !unsaved() || (await ask('Discard unsaved changes?', 'Discard'));

  if (go) {
    load(id, pack);
    remember(id);
    showButton.focus({ preventScroll: true });
  }

  return go;
}

/* Opens your published pack as it is on Telegram now. It opens as a new draft, so a saved one with your own files is never written over. */
export function editPack(pack: PackInfo) {
  const stickers = pack.stickers.map(({ emoji, ...sticker }, position) => ({ ...sticker, pack: pack.name, position, remote: sticker.id, emoji: parseEmojis(emoji) }));

  return open('', { version: 1, title: pack.title, stickers, published: pack.name });
}

/* The same stickers and name, as a pack of its own. The published one is left as it is. */
function copyPack() {
  picked.forEach((sticker) => (sticker.remote = undefined));
  target('');
  current = '';
  kept = '';
  remember('');
  say('');
  publishButton.focus({ preventScroll: true });
}

async function remove({ id, pack }: Entry) {
  if (!(await ask(`Delete "${describeSaved(pack).name}"?`, 'Delete', 'skip-pack-delete'))) {
    return;
  }

  try {
    await store('packs', 'readwrite', (packs) => packs.delete(id));
  } catch {
    return note('The draft could not be deleted.');
  }

  /* The pack stays on screen, but it now counts as unsaved. */
  if (id === current) {
    current = '';
    kept = '';
  }

  showSaved();
}

/* A line of text in place of the list. */
function note(message: string) {
  const item = document.createElement('li');

  item.textContent = message;
  list.replaceChildren(item);
}

function row(entry: Entry) {
  const item = document.createElement('li');
  const name = document.createElement('strong');
  const count = document.createElement('span');
  const actions = document.createElement('div');
  const details = describeSaved(entry.pack);
  /* The pack's name says which pack each button belongs to. */
  const openButton = button('Open', `Open ${details.name}`, () => open(entry.id, entry.pack));
  const deleteButton = button('Delete', `Delete ${details.name}`, () => remove(entry));

  deleteButton.className = 'danger';
  name.textContent = details.name;
  count.textContent = details.count;
  actions.append(openButton, deleteButton);
  item.append(name, count, actions);
  return item;
}

/* A line under the lists, for what went wrong there. */
function warn(message: string) {
  savedStatus.textContent = message;
  savedStatus.classList.toggle('error', Boolean(message));
}

/* A published pack is read fresh from Telegram, and only your own can be changed. */
async function readOwn(name: string) {
  const pack = await readPack(name);

  if (!pack.own) {
    throw new Error('You can only change your own packs.');
  }

  return pack;
}

async function edit({ name }: Published) {
  warn('');

  try {
    await editPack(await readOwn(name));
  } catch (error) {
    warn(error instanceof Error ? error.message : 'The pack could not be opened.');
  }
}

/* The pack has left Telegram, and stickers that were only in it went with it. */
export function gone(name: string) {
  writeList(readList().filter((pack) => pack.name !== name));

  if (name === published) {
    target('');
  }

  picked.splice(0, picked.length, ...picked.filter((sticker) => sticker.pack !== name));
  render();
}

async function removePublished({ name, title }: Published) {
  warn('');

  /* Asked every time, as this cannot be undone. */
  if (!(await ask(`Delete "${title}" from Telegram?`, 'Delete'))) {
    return;
  }

  const response = await fetch('/api/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }).catch(() => null);

  if (!response?.ok) {
    return warn((await response?.json().catch(() => null))?.error ?? NOT_RUNNING);
  }

  gone(name);
  showPublished();
}

function publishedRow(pack: Published) {
  const item = document.createElement('li');
  const name = document.createElement('strong');
  const actions = document.createElement('div');
  const editButton = button('Edit', `Edit ${pack.title}`, () => edit(pack));
  const deleteButton = button('Delete', `Delete ${pack.title} from Telegram`, () => removePublished(pack));

  deleteButton.className = 'danger';
  name.textContent = pack.title;
  actions.append(editButton, deleteButton);
  item.append(name, actions);
  return item;
}

const showPublished = () => publishedList.replaceChildren(...readList().map(publishedRow));

async function showSaved() {
  show(savedView);
  /* The button that was pressed is now hidden, so focus moves into the new view. */
  backButton.focus({ preventScroll: true });
  showPublished();
  warn('');

  try {
    const entries = await readAll();

    if (entries.length) {
      list.replaceChildren(...entries.map(row));
    } else {
      note('No local drafts.');
    }
  } catch {
    note('Your local drafts could not be read.');
  }
}

async function restore() {
  const entries = await readAll().catch(() => []);

  /* The name box keeps its text inside, so it has to be set up before it can be filled. */
  await customElements.whenDefined('sakuga-input');

  const entry = pickSaved(entries, remembered());

  if (entry) {
    load(entry.id, entry.pack);
  }
}


/* =========================
   Events
   ========================= */

saveButton.addEventListener('click', save);
document.querySelector('#stop-editing')!.addEventListener('click', () => open(''));
document.querySelector('#copy-pack')!.addEventListener('click', copyPack);
showButton.addEventListener('click', showSaved);
backButton.addEventListener('click', () => {
  show(packView);
  showButton.focus({ preventScroll: true });
});
document.querySelector('#new-pack')!.addEventListener('click', () => open(''));

for (const type of ['click', 'input']) {
  document.addEventListener(type, (event) => {
    /* Adding a sticker shows the pack it went into. */
    if (type === 'click' && (event.target as Element).closest('button[data-id], #add-selected')) {
      show(packView);
    }

    /* "Draft saved" is cleared as soon as the pack no longer matches. */
    if (status.textContent === 'Draft saved.' && fingerprint(title.value, picked) !== kept) {
      say('');
    }
  });
}

/* The browser asks before the page is left with changes that are not saved. */
window.addEventListener('beforeunload', (event) => unsaved() && event.preventDefault());

restore();
