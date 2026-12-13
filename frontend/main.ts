import { checkSticker } from './check';
import { decodeWebp } from './decode';
import { encodeSticker } from './encode';

const fileInput = document.querySelector<HTMLInputElement>('#file')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const result = document.querySelector<HTMLElement>('#result')!;
const videos = result.querySelectorAll('video');
const original = document.querySelector<HTMLImageElement>('#original')!;
const download = document.querySelector<HTMLAnchorElement>('#download')!;
const report = document.querySelector<HTMLPreElement>('#report')!;

async function convert(file: File) {
  const started = performance.now();
  const animation = await decodeWebp(file);
  const { blob, plan, seconds, attempt } = await encodeSticker(animation);
  const time = Math.round(performance.now() - started);
  const check = await checkSticker(blob, animation, plan);

  URL.revokeObjectURL(download.href);
  download.href = URL.createObjectURL(blob);
  videos.forEach((video) => (video.src = download.href));
  URL.revokeObjectURL(original.src);
  original.src = URL.createObjectURL(file);

  report.textContent = JSON.stringify(
    {
      source: {
        width: animation.sourceWidth,
        height: animation.sourceHeight,
        frames: animation.frames.length,
        seconds: Number(animation.durations.reduce((sum, duration) => sum + duration, 0).toFixed(3)),
      },
      sticker: check,
      plannedSeconds: Number(seconds.toFixed(3)),
      sizeAttempts: attempt,
      milliseconds: time,
      framesMemoryMB: Math.round((animation.frames.length * animation.width * animation.height * 4) / 1_000_000),
    },
    null,
    2,
  );
}

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];

  if (!file) {
    return;
  }

  fileInput.disabled = true;
  result.hidden = true;
  status.textContent = 'Converting…';

  try {
    await convert(file);
    result.hidden = false;
    status.textContent = '';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Conversion failed.';
  } finally {
    fileInput.disabled = false;
  }
});
