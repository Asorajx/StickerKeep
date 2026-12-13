import { button, render, sourceTile, stickerSection } from './builder';
import { ask } from './dialog';
import { readFiles, type SavedFile } from './draft';
import { store } from './storage';

const packs = document.querySelector<HTMLDivElement>('#packs')!;
const status = document.querySelector<HTMLParagraphElement>('#file-status')!;
const result = document.querySelector<HTMLElement>('#result')!;
const fileInput = document.querySelector<HTMLInputElement>('#file')!;

/* Lists a converted file like a pack's sticker. A pack link cannot contain a space, so the section's name never clashes. */
export function showFile({ id, name, file, still }: SavedFile, source = URL.createObjectURL(file)) {
  let section = packs.querySelector<HTMLElement>('[data-name="saved files"]');

  if (!section) {
    section = stickerSection('saved files', 'Saved files');
    packs.prepend(section);
  }

  const added = !section.querySelector(`[data-id="${id}"]`);

  if (added) {
    const kind = still ? ({ format: 'static', preview: 'image' } as const) : ({ format: 'video', preview: 'video' } as const);
    const sticker = { id, name, file, source, pack: '', position: 0, ...kind };
    const tile = sourceTile(() => ({ ...sticker, emoji: [] }));
    const remove = button('×', `Delete ${name}`, () => removeFile(id, name, tile));

    remove.className = 'danger delete-file';
    tile.append(remove);
    section.querySelector('ul')!.prepend(tile);
  }

  render();
  return added;
}

export const keepFile = (file: SavedFile) => store('files', 'readwrite', (files) => files.put(file, file.id));

/* Packs keep their own copy of a file, so deleting it here leaves them as they are. */
async function removeFile(id: string, name: string, tile: HTMLLIElement) {
  if (!(await ask(`Delete "${name}"?`, 'Delete', 'skip-file-delete'))) {
    return;
  }

  try {
    await store('files', 'readwrite', (files) => files.delete(id));
  } catch {
    status.textContent = `${name} could not be deleted.`;
    status.classList.add('error');
    return;
  }

  const section = tile.closest('section')!;

  tile.remove();

  /* The chosen file count goes with the preview. */
  if (result.dataset.id === id) {
    result.hidden = true;
    fileInput.value = '';
  }

  if (!section.querySelector('li')) {
    section.remove();
  }
}

/* The oldest first, as each new one is listed before the rest. */
store('files', 'readonly', (files) => files.getAll())
  .then((records) => readFiles(records).forEach((file) => showFile(file)))
  .catch(() => {
    status.textContent = 'Your saved files could not be read.';
    status.classList.add('error');
  });
