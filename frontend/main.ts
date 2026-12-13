import { detectType, isAnimatedWebp } from '../shared/format';
import { MAX_STICKERS } from '../shared/pack';
import { render, sourceTile } from './builder';
import { decodeWebp } from './decode';
import { encodeSticker } from './encode';
import './effects';
import { keepi } from './mascot/app';
import { encodeStill } from './still';

const fileInput = document.querySelector<HTMLInputElement>('#file')!;
const status = document.querySelector<HTMLParagraphElement>('#file-status')!;
const result = document.querySelector<HTMLElement>('#result')!;
const videos = result.querySelectorAll('video');
const original = document.querySelector<HTMLImageElement>('#original')!;
const download = document.querySelector<HTMLAnchorElement>('#download')!;
const info = document.querySelector<HTMLParagraphElement>('#info')!;
const packs = document.querySelector<HTMLDivElement>('#packs')!;

/* The same file always gets the same id, so it is never listed or picked twice. */
async function fileId(file: File) {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());

  return `file-${Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/* Converted files are listed like an imported pack. A pack link cannot contain a space, so the name never clashes. */
function showFile(id: string, name: string, file: Blob, source: string, still: boolean) {
  let section = packs.querySelector<HTMLElement>('[data-name="my files"]');

  if (!section) {
    const heading = document.createElement('h2');
    const list = document.createElement('ul');

    section = document.createElement('section');
    section.dataset.name = 'my files';
    heading.textContent = 'My files';
    list.className = 'stickers';
    section.append(heading, list);
    packs.prepend(section);
  }

  const added = !section.querySelector(`[data-id="${id}"]`);

  if (added) {
    const kind = still ? ({ format: 'static', preview: 'image' } as const) : ({ format: 'video', preview: 'video' } as const);
    const sticker = { id, name, file, source, pack: '', position: 0, ...kind };

    section.querySelector('ul')!.prepend(sourceTile(() => ({ ...sticker, emoji: [] })));
  }

  render();
  return added;
}

/* An animated WebP becomes a video sticker, and a still picture a still one. */
async function prepare(file: File) {
  /* A dropped folder cannot be read. */
  const start = await file.slice(0, 21).arrayBuffer().catch(() => {
    throw new Error('This file could not be read.');
  });
  const head = new Uint8Array(start);
  const type = detectType(head);

  if (!type || type === 'image/gif') {
    throw new Error('Use a WebP, PNG or JPEG file.');
  }

  if (type !== 'image/webp' || !isAnimatedWebp(head)) {
    const { blob, width, height } = await encodeStill(file);

    return { blob, still: true, details: `${width} × ${height}` };
  }

  const animation = await decodeWebp(file);
  const { blob, seconds } = await encodeSticker(animation);

  return { blob, still: false, details: `${animation.width} × ${animation.height} · ${seconds.toFixed(1)} s` };
}

async function convert(file: File) {
  const { blob, still, details } = await prepare(file);

  /* Each sticker's address is kept, as its tile and your pack still play it. */
  /* shortcut: none is released until the page closes; release unpicked ones if memory grows with many files. */
  download.href = URL.createObjectURL(blob);
  download.download = still ? 'sticker.webp' : 'sticker.webm';
  const added = showFile(await fileId(file), file.name, blob, download.href, still);

  /* A still sticker is shown in the same boxes, as their poster. */
  videos.forEach((video) => {
    video.removeAttribute(still ? 'src' : 'poster');
    video.setAttribute(still ? 'poster' : 'src', download.href);
    video.load();
  });
  URL.revokeObjectURL(original.src);
  original.src = URL.createObjectURL(file);

  info.textContent = `${details} · ${Math.ceil(blob.size / 1024)} KB`;
  return added;
}

document.querySelector('#save')!.addEventListener('click', () => download.click());

/* Files wait here and are converted one at a time, so more can be dropped while it works. */
const waiting: File[] = [];
const problems: string[] = [];
let running = false;

async function run() {
  const done = keepi.start();
  let count = 0;
  let added = 0;

  running = true;
  fileInput.disabled = true;
  result.hidden = true;
  status.classList.remove('error');

  for (let file = waiting.shift(); file; file = waiting.shift()) {
    const total = ++count + waiting.length;

    status.textContent = total > 1 ? `Converting ${count} / ${total}…` : 'Converting…';

    try {
      added += Number(await convert(file));
      result.hidden = false;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Conversion failed.';

      /* The name says which file it was, when there were several. */
      problems.push(total > 1 ? `${file.name}: ${reason}` : reason);
    }
  }

  running = false;
  fileInput.disabled = false;
  status.textContent = problems.join('\n');
  status.classList.toggle('error', problems.length > 0);
  done();

  /* Keepi shakes its head when every file is already listed. */
  keepi.react(problems.length ? 'confused' : added ? 'celebrating' : 'annoyed');
  problems.length = 0;
}

/* No more files are taken at once than a pack can hold. */
function addFiles(files: File[]) {
  const room = MAX_STICKERS - waiting.length;

  if (files.length > room) {
    problems.push(`Only ${MAX_STICKERS} files are taken at a time.`);
  }

  waiting.push(...files.slice(0, room));

  if (!running && waiting.length) {
    run();
  }
}

fileInput.addEventListener('change', () => addFiles([...(fileInput.files ?? [])]));


/* =========================
   Drag and Drop
   ========================= */

/* A picture dragged from this page also counts as a file, so those drags are ignored. */
let fromPage = false;
let dragTimer: ReturnType<typeof setTimeout>;

document.addEventListener('dragstart', () => (fromPage = true));
document.addEventListener('dragend', () => (fromPage = false));

/* Left alone, the browser opens a dropped file or link and the pack is lost. A link may still go into a text box. */
function takes(event: DragEvent) {
  const types = event.dataTransfer?.types ?? [];
  const textBox = event.composedPath()[0] instanceof HTMLInputElement && event.composedPath()[0] !== fileInput;

  return types.includes('Files') || (types.includes('text/uri-list') && !textBox);
}

/* The browser repeats this event, so silence means the file has left. */
window.addEventListener('dragover', (event) => {
  if (takes(event)) {
    event.preventDefault();

    if (!fromPage) {
      document.body.classList.add('dropping');
      clearTimeout(dragTimer);
      dragTimer = setTimeout(() => document.body.classList.remove('dropping'), 200);
    }
  }
});

window.addEventListener('drop', (event) => {
  if (!takes(event)) {
    return;
  }

  event.preventDefault();
  document.body.classList.remove('dropping');

  /* Nothing is added while the pack is being published. */
  if (fromPage || fileInput.closest('[inert]')) {
    return;
  }

  const files = [...event.dataTransfer!.files];

  if (files.length) {
    fileInput.value = '';
    addFiles(files);
  } else {
    /* A link is never opened or fetched. */
    status.textContent = 'That drop had no file. Save the sticker first, then choose it.';
    status.classList.add('error');
    keepi.react('confused');
  }
});
