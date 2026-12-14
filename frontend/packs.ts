import { MAX_TITLE, parsePackName, type PackInfo } from '../shared/pack';
import { button as tileButton, NOT_RUNNING, render, sourceTile, stickerSection } from './builder';
import { parseEmojis } from './draft';
import { impact } from './effects';
import { editCopy } from './files';
import { keepi } from './mascot/app';
import { editPack, listPack } from './saved';
import './vendor/sakuga-input.js';

const form = document.querySelector<HTMLFormElement>('#import')!;
const linkInput = document.querySelector<HTMLElement & { value: string }>('#link')!;
const button = form.querySelector('button')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const packs = document.querySelector<HTMLDivElement>('#packs')!;
const choice = document.querySelector<HTMLDivElement>('#choice')!;
const choiceText = document.querySelector<HTMLParagraphElement>('#choice-text')!;
const editButton = document.querySelector<HTMLButtonElement>('#edit-original')!;
const copyButton = document.querySelector<HTMLButtonElement>('#import-copy')!;

/* Your own pack, waiting for you to say what to do with it. */
let offered: PackInfo | null = null;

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

/* The pack's stickers arrive in the library. */
function importPack(pack: PackInfo) {
  showPack(pack);
  impact(packs.querySelector('h2')!);
  keepi.react('celebrating');
}

/* Only your own pack is asked about. Nothing changes until a button is pressed. */
function offer(pack: PackInfo | null) {
  offered = pack;
  choice.hidden = !pack;

  if (pack) {
    choiceText.textContent = `“${pack.title}” is your pack.`;
    editButton.focus({ preventScroll: true });
    keepi.react('happy');
  }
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

  offer(null);
  button.disabled = true;
  button.textContent = 'Importing…';
  /* The words are read out, and the button shows them, so no line is added to the page. */
  status.textContent = 'Importing…';
  status.classList.remove('error');
  status.classList.add('unseen');

  try {
    const pack = await readPack(name);

    linkInput.value = '';
    status.textContent = '';

    /* The server says whether the pack is yours. Yours goes back into the On Telegram list. */
    if (pack.own) {
      listPack(pack.name, pack.title);
      offer(pack);
    } else {
      importPack(pack);
    }
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Import failed.';
    status.classList.add('error');
    keepi.react('confused');
  } finally {
    status.classList.remove('unseen');
    button.textContent = 'Import';
    button.disabled = false;
    done();
  }
});

editButton.addEventListener('click', async () => {
  if (!offered) {
    return;
  }

  try {
    /* The choice stays if unsaved changes are kept. */
    if (await editPack(await readPack(offered.name))) {
      offer(null);
      document.querySelector('.builder')!.scrollIntoView({ block: 'nearest' });
    }
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'The pack could not be opened.';
    status.classList.add('error');
  }
});

copyButton.addEventListener('click', () => {
  if (offered) {
    importPack(offered);
    offer(null);
    packs.querySelector<HTMLButtonElement>('.select-all')!.focus({ preventScroll: true });
  }
});
