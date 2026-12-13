import { INPUT } from '../shared/limits';
import { detectType } from '../shared/format';

const files = document.querySelector<HTMLDivElement>('#files')!;
const report = document.querySelector<HTMLPreElement>('#report')!;

/* Counted so the report itself shows whether anything tried to leave this site. */
let blocked = 0;
window.addEventListener('securitypolicyviolation', () => blocked++);

function outsideRequests() {
  return performance.getEntriesByType('resource').filter((entry) => !entry.name.startsWith(`${location.origin}/`) && !entry.name.startsWith('blob:')).length;
}

/* A dropped link is only described, never opened or fetched. Its path may be private. */
function describeText(type: string, text: string) {
  const link = type === 'text/uri-list' ? URL.parse(text.split('\n')[0].trim()) : null;

  return { type, characters: text.length, ...(link && { from: `${link.protocol}//${link.host}` }) };
}

/* Reads the facts about one received file from its own bytes. */
async function describeFile(file: File) {
  const facts = { name: file.name, claimedType: file.type, bytes: file.size };

  if (file.size > INPUT.bytes) {
    return { ...facts, problem: 'Larger than 10 MB.' };
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const type = detectType(data);

  if (!type) {
    return { ...facts, problem: 'Not a PNG, JPEG, GIF or WebP image.' };
  }

  const decoder = new ImageDecoder({ data, type });

  try {
    await decoder.completed;
    await decoder.tracks.ready;

    const track = decoder.tracks.selectedTrack!;
    let width = 0;
    let height = 0;
    let microseconds = 0;

    for (let index = 0; index < Math.min(track.frameCount, INPUT.frames); index++) {
      const { image } = await decoder.decode({ frameIndex: index });

      width = image.displayWidth;
      height = image.displayHeight;
      microseconds += image.duration ?? 0;
      image.close();
    }

    return {
      ...facts,
      realType: type,
      width,
      height,
      frames: track.frameCount,
      seconds: Number((microseconds / 1_000_000).toFixed(3)),
      loops: track.repetitionCount === Infinity ? 'forever' : track.repetitionCount,
    };
  } catch {
    return { ...facts, realType: type, problem: 'The image could not be read.' };
  } finally {
    decoder.close();
  }
}

/* Shows the image and lets the received bytes be saved unchanged. */
function showFile(file: File) {
  const url = URL.createObjectURL(file);
  const image = document.createElement('img');
  const link = document.createElement('a');

  image.src = url;
  image.alt = 'Dropped image';
  link.href = url;
  link.download = file.name || 'dropped';
  link.textContent = 'Save received file';
  files.append(image, link);
}

/* Cancelling both events stops the browser from opening a dropped link. */
window.addEventListener('dragover', (event) => event.preventDefault());

window.addEventListener('drop', async (event) => {
  event.preventDefault();

  const data = event.dataTransfer;

  if (!data) {
    return;
  }

  /* The drop data is emptied after the first await, so copy it all now. */
  const types = [...data.types];
  const received = [...data.files].slice(0, 5);
  const text = types.filter((type) => type !== 'Files').map((type) => describeText(type, data.getData(type)));

  files.querySelectorAll('img').forEach((image) => URL.revokeObjectURL(image.src));
  files.replaceChildren();
  report.textContent = 'Reading…';

  const facts = await Promise.all(received.map(describeFile));

  received.forEach(showFile);
  report.textContent = JSON.stringify({ types, files: facts, text, outsideRequests: outsideRequests(), blocked }, null, 2);
});
