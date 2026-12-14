import { detectType, isAnimatedWebp } from '../shared/format';
import { isTooLong } from '../shared/limits';
import { MAX_STICKERS } from '../shared/pack';
import { decodeImage, decodeWebm } from './decode';
import { encodeSticker } from './encode';
import { fileId, keepFile, showFile } from './files';
import { keepi } from './mascot/app';
import { showProgress } from './progress';
import { encodeStill } from './still';
import { chooseLength } from './trim';
import './vendor/sakuga-dropzone.js';

/* The online version has no server, so it leaves out everything that needs Telegram. */
document.documentElement.classList.toggle('site', import.meta.env.MODE === 'site');

const fileInput = document.querySelector<HTMLInputElement>('#file')!;
const status = document.querySelector<HTMLParagraphElement>('#file-status')!;

/* A moving file becomes a video sticker, and a still picture a still one. */
async function prepare(file: File) {
  /* A dropped folder cannot be read. */
  const start = await file.slice(0, 21).arrayBuffer().catch(() => {
    throw new Error('This file could not be read.');
  });
  const head = new Uint8Array(start);
  const type = detectType(head);

  if (!type) {
    throw new Error('Use a WebP, PNG, JPEG, GIF or WebM file.');
  }

  let animation = null;

  if (type === 'video/webm') {
    animation = await decodeWebm(file);
  } else if (type === 'image/gif' || (type === 'image/webp' && isAnimatedWebp(head))) {
    animation = await decodeImage(file);
  }

  if (!animation) {
    const { blob } = await encodeStill(file);

    return { blob, still: true, key: '' };
  }

  let { durations } = animation;
  let key = '';

  if (isTooLong(durations)) {
    const choice = await chooseLength(file.name, animation);

    if (!choice) {
      return null;
    }

    ({ durations, key } = choice);
  }

  const { blob } = await encodeSticker({ ...animation, durations });

  return { blob, still: false, key };
}

/* Says whether the sticker is new, or nothing when the file was skipped. */
async function convert(file: File) {
  const prepared = await prepare(file);

  if (!prepared) {
    return;
  }

  const { blob, still, key } = prepared;

  const saved = { id: `${await fileId(file)}${key}`, name: file.name, file: blob, still, savedAt: Date.now() };

  /* Each sticker's address is kept, as its tile and your pack still play it. */
  /* shortcut: none is released until the page closes; release unpicked ones if memory grows with many files. */
  const added = showFile(saved, URL.createObjectURL(blob));

  /* It is still listed if saving fails, so it can be used until the page is closed. */
  if (added) {
    await keepFile(saved).catch(() => problems.push(`${file.name} could not be saved.`));
  }

  return added;
}

/* Files wait here and are converted one at a time, so more can be dropped while it works. */
const waiting: File[] = [];
const problems: string[] = [];
let running = false;

async function run() {
  const done = keepi.start();
  const bar = showProgress('Converting', document.querySelector<HTMLElement>('#dropzone')!, true);
  let count = 0;
  let added = 0;
  let converted = 0;

  running = true;
  fileInput.disabled = true;
  status.classList.remove('error');

  for (let file = waiting.shift(); file; file = waiting.shift()) {
    const total = ++count + waiting.length;

    bar.set(count - 1, total);
    status.textContent = total > 1 ? `Converting ${count} / ${total}…` : 'Converting…';

    try {
      const isNew = await convert(file);

      if (isNew !== undefined) {
        converted++;
        added += Number(isNew);
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Conversion failed.';

      /* The name says which file it was, when there were several. */
      problems.push(total > 1 ? `${file.name}: ${reason}` : reason);
    }
  }

  running = false;
  fileInput.disabled = false;
  converted ? bar.finish() : bar.stop();

  /* The box is emptied, so the same file can be chosen again. */
  fileInput.value = '';
  status.textContent = problems.join('\n');
  status.classList.toggle('error', problems.length > 0);
  done();

  /* Keepi shakes its head when every file is already listed. */
  if (problems.length || converted) {
    keepi.react(problems.length ? 'confused' : added ? 'celebrating' : 'annoyed');
  }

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

/* The drawn box stands in for the file input. */
document.querySelector('#dropzone')!.addEventListener('click', () => fileInput.click());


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
