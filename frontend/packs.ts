import { MAX_TITLE, parsePackName, type PackInfo } from '../shared/pack';
import { NOT_RUNNING, render, sourceTile, stickerSection } from './builder';
import { parseEmojis } from './draft';
import './effects';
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

function tile(pack: PackInfo, position: number) {
  const { emoji, ...sticker } = pack.stickers[position];

  /* Read on each use, so typing a new emoji in your pack never changes the source. */
  return sourceTile(() => ({ ...sticker, pack: pack.name, position, emoji: parseEmojis(emoji) }));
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
