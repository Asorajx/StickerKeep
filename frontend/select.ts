import { drafts, picked, render } from './builder';
import { addAll, overlaps } from './draft';
import { squash } from './effects';
import { keepi } from './mascot/app';

const packs = document.querySelector<HTMLDivElement>('#packs')!;
const addButton = document.querySelector<HTMLButtonElement>('#add-selected')!;
const status = document.querySelector<HTMLParagraphElement>('#publish-status')!;
const deleteButton = document.querySelector<HTMLButtonElement>('#delete-selected')!;

const FULL = 'Your pack is full.';

/* The selection is kept on the tiles themselves, so a removed tile leaves it too. */
const tilesIn = (parent: Element) => [...parent.querySelectorAll<HTMLButtonElement>('button[data-id]')];
const isSelected = (tile: Element) => tile.classList.contains('selected');
const selected = () => tilesIn(packs).filter(isSelected);

function mark(tile: Element, on: boolean) {
  tile.classList.toggle('selected', on);

  if (on) {
    tile.setAttribute('aria-description', 'Selected');
  } else {
    tile.removeAttribute('aria-description');
  }
}

/* The button is inside a watched list, so only a real change is written. */
function label(button: HTMLButtonElement, count: number, text: string) {
  button.hidden = !count;

  if (count && button.textContent !== text) {
    button.textContent = text;
  }
}

/* The Add and Delete buttons stand beside the Select all of the first list with a selected sticker. */
function place(count: number) {
  /* Only your own files can be deleted. A pack's stickers have no Delete button of their own. */
  const files = selected().filter((tile) => tile.parentElement!.querySelector('.delete-file')).length;
  const section = [...packs.querySelectorAll('section')].find((list) => tilesIn(list).some(isSelected));
  const all = section?.querySelector('.select-all');

  label(addButton, count, `Add ${count} to pack`);
  label(deleteButton, files, `Delete ${files}`);

  if (all && (addButton.nextElementSibling !== all || deleteButton.nextElementSibling !== addButton)) {
    all.before(deleteButton, addButton);
  }
}

/* Keeps the Add button and each list's Select all button in step with the tiles. */
function update() {
  place(selected().length);

  for (const section of packs.querySelectorAll('section')) {
    const tally = section.querySelector('.tally')!;
    const size = String(tilesIn(section).length);

    if (tally.textContent !== size) {
      tally.textContent = size;
    }

    const all = section.querySelector('.select-all')!;
    const text = tilesIn(section).every(isSelected) ? 'Unselect all' : 'Select all';

    /* Only a real change is written, as writing it is itself a change to the list. */
    if (all.textContent !== text) {
      all.textContent = text;
      all.setAttribute('aria-label', `${text} in ${section.querySelector('h2')!.textContent}`);
    }
  }
}

function flip(tile: Element) {
  mark(tile, !isSelected(tile));
  squash(tile);
  update();
}

function clear() {
  selected().forEach((tile) => mark(tile, false));
  update();
}

/* Ctrl + click selects a sticker without adding it, so the click goes no further. */
packs.addEventListener(
  'click',
  (event) => {
    const target = event.target as Element;
    const all = target.closest('.select-all');
    const tile = target.closest('button[data-id]');

    if (all) {
      const tiles = tilesIn(all.closest('section')!);
      const on = !tiles.every(isSelected);

      tiles.forEach((other) => mark(other, on));
      update();
    } else if (tile && (event.ctrlKey || event.metaKey)) {
      event.stopPropagation();
      flip(tile);
    }
  },
  { capture: true },
);

/* A key press does not carry Ctrl through to the click, so Ctrl + Enter is handled here. */
packs.addEventListener('keydown', (event) => {
  const tile = (event.target as Element).closest('button[data-id]');

  if (tile && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    flip(tile);
  }
});

addButton.addEventListener('click', () => {
  const { added, left } = addAll(picked, selected().map((tile) => drafts.get(tile)!()));
  /* The button hides, so a keyboard user is left on its list's Select all. */
  const next = document.activeElement === addButton ? addButton.closest('section')?.querySelector<HTMLButtonElement>('.select-all') : null;

  clear();
  next?.focus({ preventScroll: true });
  render();
  keepi.react(added ? 'happy' : 'annoyed');

  if (left || status.textContent === FULL) {
    status.textContent = left ? FULL : '';
    status.classList.toggle('error', Boolean(left));
  }
});


/* Clicking empty space clears the selection. */
document.querySelector('[aria-label="Sources"]')!.addEventListener('click', (event) => {
  if (!(event.target as Element).closest('button, input, sakuga-input, sakuga-dropzone, a, .view-head')) {
    clear();
  }
});

document.addEventListener('keydown', (event) => event.key === 'Escape' && !document.querySelector('dialog[open]') && clear());

/* Lists come and go as packs are imported and files are deleted. */
new MutationObserver(update).observe(packs, { childList: true, subtree: true });


/* =========================
   Selection Box
   ========================= */

/* Dragging with a mouse draws a box, and selects the stickers it touches. A finger is left to scroll. */
/* shortcut: the page does not scroll by itself at its edges, use the wheel while dragging. */
let start: { x: number; y: number; before: Set<Element> } | null = null;
let box: HTMLDivElement | null = null;

packs.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button === 0 && !(event.target as Element).closest('.delete-file, .edit-file, .view-head')) {
    /* With Ctrl held, the box adds to what is already selected. */
    start = { x: event.pageX, y: event.pageY, before: new Set(event.ctrlKey || event.metaKey ? selected() : []) };
  }
});

window.addEventListener('pointermove', (event) => {
  /* A small shake of the hand is still a click. */
  if (!start || (!box && Math.hypot(event.pageX - start.x, event.pageY - start.y) < 6)) {
    return;
  }

  if (!box) {
    box = document.createElement('div');
    box.className = 'select-box';
    document.body.append(box);
  }

  const area = {
    left: Math.min(start.x, event.pageX),
    top: Math.min(start.y, event.pageY),
    right: Math.max(start.x, event.pageX),
    bottom: Math.max(start.y, event.pageY),
  };

  Object.assign(box.style, { left: `${area.left}px`, top: `${area.top}px`, width: `${area.right - area.left}px`, height: `${area.bottom - area.top}px` });

  for (const tile of tilesIn(packs)) {
    const { left, top, right, bottom } = tile.getBoundingClientRect();
    const onPage = { left: left + scrollX, top: top + scrollY, right: right + scrollX, bottom: bottom + scrollY };

    mark(tile, start.before.has(tile) || overlaps(area, onPage));
  }

  update();
});

const swallow = (event: Event) => event.stopPropagation();

function finish() {
  /* Letting go over a sticker also clicks it, which must not add it. */
  if (box) {
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }));
    box.remove();
  }

  start = null;
  box = null;
}

window.addEventListener('pointerup', finish);
window.addEventListener('pointercancel', finish);
