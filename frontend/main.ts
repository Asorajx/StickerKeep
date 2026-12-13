import { render, sourceTile } from './builder';
import { decodeWebp } from './decode';
import { encodeSticker } from './encode';
import './effects';
import { keepi } from './mascot/app';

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
function showFile(id: string, name: string, source: string) {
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
    const sticker = { id, name, source, pack: '', position: 0, format: 'video', preview: 'video' } as const;

    section.querySelector('ul')!.prepend(sourceTile(() => ({ ...sticker, emoji: [] })));
  }

  render();
  return added;
}

async function convert(file: File) {
  const animation = await decodeWebp(file);
  const { blob, seconds } = await encodeSticker(animation);

  /* Each sticker's address is kept, as its tile and your pack still play it. */
  /* shortcut: none is released until the page closes; release unpicked ones if memory grows with many files. */
  download.href = URL.createObjectURL(blob);
  const added = showFile(await fileId(file), file.name, download.href);
  videos.forEach((video) => (video.src = download.href));
  URL.revokeObjectURL(original.src);
  original.src = URL.createObjectURL(file);

  info.textContent = `${animation.width} × ${animation.height} · ${seconds.toFixed(1)} s · ${Math.ceil(blob.size / 1024)} KB`;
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
