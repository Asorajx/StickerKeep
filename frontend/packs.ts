import { MAX_TITLE, parsePackName, type PackInfo } from '../shared/pack';
import { button as tileButton, NOT_RUNNING, render, sourceTile, stickerSection } from './builder';
import { parseEmojis } from './draft';
import './effects';
import { editCopy } from './files';
import { keepi } from './mascot/app';
import './vendor/sakuga-input.js';

const form = document.querySelector<HTMLFormElement>('#import')!;
const linkInput = document.querySelector<HTMLElement & { value: string }>('#link')!;
const button = form.querySelector('button')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const packs = document.querySelector<HTMLDivElement>('#packs')!;

export async function readPack(name: string): Promise<PackInfo> {
  /* The request itself fails when the app has been stopped since the page was opened. */
  const response = await fetch(`/api/packs/${name}`).catch(() => null);
  const data = await response?.json().catch(() => null);

  if (!response?.ok || !data) {
    throw new Error(data?.error ?? NOT_RUNNING);
  }

  return data;
}

/* The preview of a video or still sticker is the sticker itself, so it can be edited. */
async function editSticker(pack: PackInfo, position: number) {
  const { id, format } = pack.stickers[position];
  const response = await fetch(`/api/packs/${pack.name}/${position}?${id}`).catch(() => null);

  if (!response?.ok) {
    status.textContent = 'This sticker could not be opened.';
    status.classList.add('error');
    return;
  }

  /* The link is shorter than the title. The bot's name and a person's mark are left off. */
  const short = pack.name.replace(/(_[0-9a-f]{6})?_by_\w+$/i, '');

  await editCopy(`${short} ${position + 1}`, await response.blob(), format === 'static');
}

function tile(pack: PackInfo, position: number) {
  const { emoji, ...sticker } = pack.stickers[position];

  /* Read on each use, so typing a new emoji in your pack never changes the source. */
  const item = sourceTile(() => ({ ...sticker, pack: pack.name, position, emoji: parseEmojis(emoji) }));

  /* A TGS sticker is a drawing the editor cannot open. */
  if (sticker.format !== 'animated') {
    const edit = tileButton('✎', `Edit sticker ${position + 1}`, () => editSticker(pack, position));

    edit.className = 'edit-file';
    item.append(edit);
  }

  return item;
}

/* Importing a pack again replaces its earlier copy. */
function showPack(pack: PackInfo) {
  const section = stickerSection(pack.name.toLowerCase(), pack.title);

  section.querySelector('ul')!.append(...pack.stickers.map((_, position) => tile(pack, position)));
  packs.querySelector(`[data-name="${section.dataset.name}"]`)?.remove();
  packs.prepend(section);
  render();
}

/* The drawn text boxes keep their real input inside, so these two things are set up here. */
document.querySelector('#title')!.shadowRoot!.querySelector('input')!.maxLength = MAX_TITLE;
linkInput.addEventListener('keydown', (event) => event.key === 'Enter' && !button.disabled && form.requestSubmit());

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = parsePackName(linkInput.value);

  if (!name) {
    status.textContent = 'This is not a sticker pack link.';
    status.classList.add('error');
    keepi.react('confused');
    return;
  }

  const done = keepi.start();

  button.disabled = true;
  status.textContent = 'Importing…';
  status.classList.remove('error');

  try {
    showPack(await readPack(name));
    linkInput.value = '';
    status.textContent = '';
    keepi.react('celebrating');
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Import failed.';
    status.classList.add('error');
    keepi.react('confused');
  } finally {
    button.disabled = false;
    done();
  }
});
