import { detectType, isAnimatedWebp } from '../shared/format';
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
  const head = new Uint8Array(await file.slice(0, 21).arrayBuffer());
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

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];

  if (!file) {
    return;
  }

  const done = keepi.start();

  fileInput.disabled = true;
  result.hidden = true;
  status.textContent = 'Converting…';
  status.classList.remove('error');

  try {
    /* Keepi shakes its head at a file that is already listed. */
    keepi.react((await convert(file)) ? 'celebrating' : 'annoyed');
    result.hidden = false;
    status.textContent = '';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Conversion failed.';
    status.classList.add('error');
    keepi.react('confused');
  } finally {
    fileInput.disabled = false;
    done();
  }
});
