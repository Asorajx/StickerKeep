import { button, picked, render, sourceTile, stickerSection } from './builder';
import { ask } from './dialog';
import { readFiles, type SavedFile } from './draft';
import { closeEditor, openEditor } from './editor';
import { smoke } from './effects';
import { store } from './storage';

const packs = document.querySelector<HTMLDivElement>('#packs')!;
const status = document.querySelector<HTMLParagraphElement>('#file-status')!;

/* The same bytes always get the same id, so a file is never listed or picked twice. */
export async function fileId(file: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());

  return `file-${Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

function fileTile(saved: SavedFile, source: string) {
  const { id, name, file, still } = saved;
  const kind = still ? ({ format: 'static', preview: 'image' } as const) : ({ format: 'video', preview: 'video' } as const);
  const sticker = { id, name, file, source, pack: '', position: 0, ...kind };
  const tile = sourceTile(() => ({ ...sticker, emoji: [] }));
  const edit = button('✎', `Edit ${name}`, () => openEditor(saved, (blob) => replaceFile(saved, blob, tile)));
  const remove = button('×', `Delete ${name}`, () => removeFile(id, name, tile));

  edit.className = 'edit-file';
  remove.className = 'danger delete-file';
  tile.append(edit, remove);
  return tile;
}

/* Lists a converted file like a pack's sticker. A pack link cannot contain a space, so the section's name never clashes. */
export function showFile(saved: SavedFile, source = URL.createObjectURL(saved.file)) {
  let section = packs.querySelector<HTMLElement>('[data-name="saved files"]');

  if (!section) {
    section = stickerSection('saved files', 'Sticker library');
    packs.prepend(section);
  }

  const added = !section.querySelector(`[data-id="${saved.id}"]`);

  if (added) {
    section.querySelector('ul')!.prepend(fileTile(saved, source));
  }

  render();
  return added;
}

export const keepFile = (file: SavedFile) => store('files', 'readwrite', (files) => files.put(file, file.id));

/* Keeps a sticker copied from a pack with your files, and opens it in the editor. */
export async function editCopy(name: string, file: Blob, still: boolean) {
  const saved = { id: await fileId(file), name, file, still, savedAt: Date.now() };

  if (showFile(saved)) {
    await keepFile(saved).catch(() => {
      status.textContent = `${name} could not be saved.`;
      status.classList.add('error');
    });
  }

  packs.querySelector<HTMLButtonElement>(`[data-id="${saved.id}"] ~ .edit-file`)!.click();
}

/* The edited sticker takes the old one's place. It has its own id, so your pack counts as changed. */
async function replaceFile(old: SavedFile, file: Blob, tile: HTMLLIElement) {
  const saved = { ...old, id: await fileId(file), file };

  if (saved.id === old.id) {
    return;
  }

  /* Both happen together, so the old sticker stays if the new one cannot be kept. */
  await store('files', 'readwrite', (files) => {
    files.delete(old.id);
    return files.put(saved, saved.id);
  }).catch(() => {
    throw new Error('The sticker could not be saved.');
  });

  const source = URL.createObjectURL(file);
  const index = picked.findIndex((sticker) => sticker.id === old.id);

  tile.replaceWith(fileTile(saved, source));

  if (index >= 0) {
    picked[index] = { ...picked[index], id: saved.id, file, source };
  }

  render();
}

/* Packs keep their own copy of a file, so deleting it here leaves them as they are. */
async function removeFile(id: string, name: string, tile: HTMLLIElement) {
  if (await ask(`Delete "${name}"?`, 'Delete', 'skip-file-delete')) {
    await discard([{ id, tile }], name);
  }
}

/* Several at once are asked about every time. */
async function removeSelected() {
  const chosen = [...packs.querySelectorAll('button[data-id].selected')]
    .filter((button) => button.parentElement!.querySelector('.delete-file'))
    .map((button) => ({ id: (button as HTMLButtonElement).dataset.id!, tile: button.parentElement as HTMLLIElement }));
  const what = chosen.length === 1 ? '1 sticker' : `${chosen.length} stickers`;

  if (chosen.length && (await ask(`Delete ${what}?`, 'Delete'))) {
    await discard(chosen, what);
  }
}

/* The files leave the browser first, so a tile is only removed once its file has gone. */
async function discard(chosen: { id: string; tile: HTMLLIElement }[], what: string) {
  try {
    /* One change holds them all, so either every file goes or none does. */
    await store('files', 'readwrite', (files) => chosen.map(({ id }) => files.delete(id)).at(-1)!);
  } catch {
    status.textContent = `${what} could not be deleted.`;
    status.classList.add('error');
    return;
  }

  const section = chosen[0].tile.closest('section')!;

  for (const { id, tile } of chosen) {
    smoke(tile);
    tile.remove();
    closeEditor(id);
  }

  if (!section.querySelector('li')) {
    section.remove();
  } else if (!document.activeElement || document.activeElement === document.body || document.activeElement.id === 'delete-selected') {
    section.querySelector<HTMLButtonElement>('.select-all')!.focus({ preventScroll: true });
  }
}

document.querySelector('#delete-selected')!.addEventListener('click', removeSelected);

/* The oldest first, as each new one is listed before the rest. */
store('files', 'readonly', (files) => files.getAll())
  .then((records) => readFiles(records).forEach((file) => showFile(file)))
  .catch(() => {
    status.textContent = 'Your sticker library could not be read.';
    status.classList.add('error');
  });
