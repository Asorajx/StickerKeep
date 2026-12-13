import { shorten, TELEGRAM_VIDEO, totalTime } from '../shared/limits';
import type { Animation } from './decode';
import { play } from './play';

const dialog = document.querySelector<HTMLDialogElement>('#trim')!;
const heading = dialog.querySelector<HTMLParagraphElement>('#trim-name')!;
const canvas = dialog.querySelector('canvas')!;
const [trimChoice, speedChoice] = dialog.querySelectorAll<HTMLInputElement>('[name="fit"]');
const slider = dialog.querySelector<HTMLInputElement>('[type="range"]')!;
const span = dialog.querySelector<HTMLParagraphElement>('#trim-span')!;
const [cancelButton, addButton] = dialog.querySelectorAll('button');

cancelButton.addEventListener('click', () => dialog.close());
addButton.addEventListener('click', () => dialog.close('add'));

/* Asks how to fit a long animation into the limit, while playing the result. Gives nothing when it is cancelled. */
export async function chooseLength(name: string, animation: Animation) {
  const total = totalTime(animation.durations);
  const context = canvas.getContext('2d')!;
  let durations: number[];
  let stop = () => {};

  const start = () => (trimChoice.checked ? Number(slider.value) : undefined);

  function update() {
    const from = start();

    durations = shorten(animation.durations, from);
    stop();
    stop = play(durations, (index) => context.putImageData(animation.frames[index], 0, 0));
    slider.hidden = from === undefined;
    span.textContent =
      from === undefined
        ? `${total.toFixed(1)} s → ${TELEGRAM_VIDEO.seconds} s`
        : `${from.toFixed(1)} – ${(from + TELEGRAM_VIDEO.seconds).toFixed(1)} s of ${total.toFixed(1)} s`;
  }

  heading.textContent = name;
  Object.assign(canvas, { width: animation.width, height: animation.height });
  slider.max = String(Math.floor((total - TELEGRAM_VIDEO.seconds) * 10) / 10);
  slider.value = '0';
  trimChoice.checked = true;
  speedChoice.checked = false;
  dialog.oninput = update;
  dialog.returnValue = '';
  update();
  dialog.showModal();

  await new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));
  stop();

  if (dialog.returnValue !== 'add') {
    return null;
  }

  /* The key tells apart different cuts of one file. */
  const from = start();

  return { durations: durations!, key: from === undefined ? '-speed' : `-from-${from.toFixed(1)}` };
}
