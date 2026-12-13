import { button, picked, render } from './builder';
import { ask } from './dialog';
import { add, describeSaved, fingerprint, pickSaved, readSaved, toSaved, type SavedPack } from './draft';
import './effects';
import { keepi } from './mascot/app';
import { store } from './storage';
import './vendor/sakuga-input.js';

const title = document.querySelector<HTMLElement & { value: string }>('#title')!;
const saveButton = document.querySelector<HTMLButtonElement>('#save-pack')!;
const status = document.querySelector<HTMLParagraphElement>('#publish-status')!;
const packView = document.querySelector<HTMLDivElement>('#pack-view')!;
const savedView = document.querySelector<HTMLDivElement>('#saved-view')!;
const list = document.querySelector<HTMLUListElement>('#saved-list')!;

interface Entry {
  id: string;
  savedAt: number;
  pack: SavedPack;
}

/* The saved copy of the pack on screen: its id, and what it held. Both are empty for a new pack. */
let current = '';
let kept = '';

const unsaved = () => Boolean(picked.length) && fingerprint(title.value, picked) !== kept;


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


/* =========================
   The Pack on Screen
   ========================= */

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
  current = id;
  kept = pack ? fingerprint(pack.title, pack.stickers) : '';
  say('');
  show(packView);
}

async function save() {
  const pack = toSaved(title.value, picked);
  const id = current || crypto.randomUUID();

  try {
    await store('packs', 'readwrite', (packs) => packs.put({ ...pack, savedAt: Date.now() }, id));
  } catch {
    keepi.react('confused');
    return say('The pack could not be saved.', true);
  }

  current = id;
  kept = fingerprint(pack.title, pack.stickers);
  remember(id);
  say('Saved.');
  keepi.react('happy');
}


/* =========================
   Saved Packs
   ========================= */

/* Another pack replaces the one on screen, so unsaved changes are asked about first. */
async function open(id: string, pack?: SavedPack) {
  if (!unsaved() || (await ask('Discard unsaved changes?', 'Discard'))) {
    load(id, pack);
    remember(id);
  }
}

async function remove({ id, pack }: Entry) {
  if (!(await ask(`Delete "${describeSaved(pack).name}"?`, 'Delete', 'skip-pack-delete'))) {
    return;
  }

  try {
    await store('packs', 'readwrite', (packs) => packs.delete(id));
  } catch {
    return note('The pack could not be deleted.');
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

async function showSaved() {
  show(savedView);

  try {
    const entries = await readAll();

    if (entries.length) {
      list.replaceChildren(...entries.map(row));
    } else {
      note('No saved packs.');
    }
  } catch {
    note('Your saved packs could not be read.');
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
document.querySelector('#show-saved')!.addEventListener('click', showSaved);
document.querySelector('#back')!.addEventListener('click', () => show(packView));
document.querySelector('#new-pack')!.addEventListener('click', () => open(''));

for (const type of ['click', 'input']) {
  document.addEventListener(type, (event) => {
    /* Adding a sticker shows the pack it went into. */
    if (type === 'click' && (event.target as Element).closest('button[data-id], #add-selected')) {
      show(packView);
    }

    /* "Saved" is cleared as soon as the pack no longer matches. */
    if (status.textContent === 'Saved.' && fingerprint(title.value, picked) !== kept) {
      say('');
    }
  });
}

/* The browser asks before the page is left with changes that are not saved. */
window.addEventListener('beforeunload', (event) => unsaved() && event.preventDefault());

restore();
