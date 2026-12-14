import { add, MAX_STICKERS, move, parseEmojis, remove, type DraftSticker } from './draft';
import { land, pop, smoke, squash } from './effects';
import { openPicker } from './emoji';
import { keepi } from './mascot/app';

const list = document.querySelector<HTMLOListElement>('#picked')!;
const count = document.querySelector<HTMLParagraphElement>('#count')!;
export const picked: DraftSticker[] = [];
const items = new Map<string, HTMLLIElement>();

/* How to make each tile's sticker, so several can be added at once. */
export const drafts = new WeakMap<Element, () => DraftSticker>();

export const NOT_RUNNING = 'StickerKeep is not running on this computer.';

/* A titled list of sticker tiles, for an imported pack or your own files. */
export function stickerSection(name: string, title: string) {
  const section = document.createElement('section');
  const head = document.createElement('div');
  const heading = document.createElement('h2');
  const list = document.createElement('ul');

  const tally = document.createElement('span');

  section.dataset.name = name;
  heading.textContent = title;
  tally.className = 'tally';
  list.className = 'stickers';
  head.className = 'view-head';
  head.append(heading, tally, button('Select all', `Select all in ${title}`, () => {}));
  head.lastElementChild!.className = 'select-all';
  section.append(head, list);
  return section;
}

/* Shows a ring until the preview arrives, or the emoji if it never does. */
function awaitMedia<T extends HTMLElement>(media: T, loaded: string, label: string) {
  media.classList.add('loading');
  media.addEventListener(loaded, () => media.classList.remove('loading'), { once: true });
  media.addEventListener('error', () => media.replaceWith(label), { once: true });
  return media;
}

/* Draws one sticker's preview. Emojis come from other people, so they are only ever set as text. */
function stickerMedia({ pack, position, preview, emoji, id, source = `/api/packs/${pack}/${position}?${id}`, name = '' }: DraftSticker) {
  const label = emoji.join('') || name;

  if (preview === 'video') {
    const video = document.createElement('video');

    Object.assign(video, { src: source, autoplay: true, loop: true, muted: true, playsInline: true });
    video.setAttribute('aria-label', label);
    return awaitMedia(video, 'loadeddata', label);
  }

  if (preview === 'image') {
    const image = document.createElement('img');

    Object.assign(image, { src: source, alt: label, loading: 'lazy', draggable: false });
    return awaitMedia(image, 'load', label);
  }

  const text = document.createElement('span');

  text.textContent = label;
  return text;
}

function toggle(sticker: DraftSticker, pressed: Element) {
  const added = add(picked, sticker);

  if (added) {
    keepi.react('happy');
    pop(pressed);
    squash(pressed);
  } else {
    /* A full pack refuses a new sticker, and then nothing leaves it. */
    const row = items.get(sticker.id);

    if (row) {
      smoke(row);
    }

    remove(picked, sticker.id);
  }

  render();

  /* Only a single pick moves, so adding many at once stays calm. */
  if (added) {
    land(items.get(sticker.id)!);
  }
}

/* A tile is a button that adds the sticker to your pack, or takes it out again. */
export function sourceTile(draft: () => DraftSticker) {
  const item = document.createElement('li');
  const button = document.createElement('button');

  Object.assign(button, { type: 'button', onclick: () => toggle(draft(), button) });
  button.dataset.id = draft().id;
  drafts.set(button, draft);
  button.append(stickerMedia(draft()));
  item.append(button);
  return item;
}

export function button(text: string, label: string, onClick: () => void) {
  const element = document.createElement('button');

  Object.assign(element, { type: 'button', textContent: text, onclick: onClick });
  element.setAttribute('aria-label', label);
  return element;
}

function createItem(sticker: DraftSticker) {
  const item = document.createElement('li');
  const thumbnail = document.createElement('div');
  const emoji = document.createElement('input');
  const controls = document.createElement('div');
  const index = () => picked.findIndex((other) => other.id === sticker.id);
  const shift = (step: number) => {
    move(picked, index(), index() + step);
    render();
  };
  const validate = () => emoji.setCustomValidity(sticker.emoji.length ? '' : 'Emoji only');

  thumbnail.className = 'thumbnail';
  thumbnail.append(stickerMedia(sticker));

  /* A copy of the picture follows the pointer, and the place under it is highlighted. */
  const ghost = document.createElement('div');
  const dragging = () => ghost.isConnected;
  const targetAt = ({ clientX, clientY }: PointerEvent) => document.elementFromPoint(clientX, clientY)?.closest('#picked li');
  const follow = ({ clientX, clientY }: PointerEvent) => Object.assign(ghost.style, { left: `${clientX}px`, top: `${clientY}px` });
  const highlight = (target?: Element | null) => {
    list.querySelector('.drop-target')?.classList.remove('drop-target');

    if (target !== item) {
      target?.classList.add('drop-target');
    }
  };

  ghost.className = 'ghost';

  /* Pointer events are used so that dragging works with a mouse, pen or finger. */
  thumbnail.addEventListener('pointerdown', (event) => {
    if (event.button === 0) {
      event.preventDefault();
      thumbnail.setPointerCapture(event.pointerId);
      ghost.replaceChildren(stickerMedia(sticker));
      ghost.style.width = `${thumbnail.offsetWidth}px`;
      follow(event);
      document.body.append(ghost);
      item.classList.add('dragging');
    }
  });
  thumbnail.addEventListener('pointermove', (event) => {
    if (dragging()) {
      follow(event);
      highlight(targetAt(event));
    }
  });
  thumbnail.addEventListener('pointerup', (event) => {
    const target = targetAt(event);

    if (target && dragging()) {
      move(picked, index(), [...list.children].indexOf(target));
      render();
    }
  });
  thumbnail.addEventListener('lostpointercapture', () => {
    ghost.remove();
    highlight();
    item.classList.remove('dragging');
  });

  /* No on-screen keyboard, as it would cover the picker. Typing still works. */
  Object.assign(emoji, { type: 'text', value: sticker.emoji.join(''), required: true, inputMode: 'none' });
  emoji.addEventListener('click', () => openPicker(emoji));
  emoji.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      openPicker(emoji, true);
    }
  });
  emoji.setAttribute('aria-label', 'Emoji');
  emoji.addEventListener('input', () => {
    sticker.emoji = parseEmojis(emoji.value);
    validate();
  });
  validate();

  controls.append(
    button('‹', 'Move earlier', () => shift(-1)),
    button('×', 'Remove', () => toggle(sticker, item)),
    button('›', 'Move later', () => shift(1)),
  );
  item.append(thumbnail, emoji, controls);
  return item;
}

/* Existing items are kept and only moved, so previews are not loaded again. */
export function render() {
  const focused = document.activeElement as HTMLElement | null;

  for (const [id, item] of items) {
    if (!picked.some((sticker) => sticker.id === id)) {
      item.remove();
      items.delete(id);
    }
  }

  picked.forEach((sticker, index) => {
    const item = items.get(sticker.id) ?? createItem(sticker);

    items.set(sticker.id, item);

    if (list.children[index] !== item) {
      list.insertBefore(item, list.children[index] ?? null);
    }
  });

  if (focused?.isConnected) {
    focused.focus();
  }

  count.textContent = `${picked.length} / ${MAX_STICKERS}`;

  for (const tile of document.querySelectorAll<HTMLButtonElement>('button[data-id]')) {
    tile.setAttribute('aria-pressed', String(picked.some((sticker) => sticker.id === tile.dataset.id)));
  }
}
