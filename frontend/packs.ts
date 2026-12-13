import { parsePackName, type PackInfo } from '../shared/pack';
import { render, stickerMedia, toggle } from './builder';
import { parseEmojis } from './draft';

const form = document.querySelector<HTMLFormElement>('#import')!;
const linkInput = document.querySelector<HTMLInputElement>('#link')!;
const button = form.querySelector('button')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const packs = document.querySelector<HTMLDivElement>('#packs')!;

async function readPack(name: string): Promise<PackInfo> {
  /* The request itself fails when the app has been stopped since the page was opened. */
  const response = await fetch(`/api/packs/${name}`).catch(() => null);
  const data = await response?.json().catch(() => null);

  if (!response?.ok || !data) {
    throw new Error(data?.error ?? 'StickerKeep is not running on this computer.');
  }

  return data;
}

/* A tile is a button that adds the sticker to your pack, or takes it out again. */
function tile(pack: PackInfo, position: number) {
  const { emoji, ...sticker } = pack.stickers[position];
  /* Read on each use, so typing a new emoji in your pack never changes the source. */
  const draft = () => ({ ...sticker, pack: pack.name, position, emoji: parseEmojis(emoji) });
  const item = document.createElement('li');
  const button = document.createElement('button');

  Object.assign(button, { type: 'button', onclick: () => toggle(draft()) });
  button.dataset.id = sticker.id;
  button.append(stickerMedia(draft()));
  item.append(button);
  return item;
}

/* Importing a pack again replaces its earlier copy. */
function showPack(pack: PackInfo) {
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  const list = document.createElement('ul');

  section.dataset.name = pack.name.toLowerCase();
  heading.textContent = pack.title;
  list.className = 'stickers';
  list.append(...pack.stickers.map((_, position) => tile(pack, position)));
  section.append(heading, list);
  packs.querySelector(`[data-name="${section.dataset.name}"]`)?.remove();
  packs.prepend(section);
  render();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = parsePackName(linkInput.value);

  if (!name) {
    status.textContent = 'This is not a sticker pack link.';
    return;
  }

  button.disabled = true;
  status.textContent = 'Importing…';

  try {
    showPack(await readPack(name));
    linkInput.value = '';
    status.textContent = '';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Import failed.';
  } finally {
    button.disabled = false;
  }
});
