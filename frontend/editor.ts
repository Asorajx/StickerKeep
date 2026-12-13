import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { contentBounds, fitSize, place, shorten, TELEGRAM_VIDEO, totalTime } from '../shared/limits';
import type { Animation } from './decode';
import type { SavedFile } from './draft';
import { encodeSticker } from './encode';
import { play } from './play';
import { encodeStill } from './still';

const panel = document.querySelector<HTMLDivElement>('#editor')!;
const heading = document.querySelector<HTMLParagraphElement>('#edit-name')!;
const canvas = panel.querySelector('canvas')!;
const shapes = panel.querySelectorAll<HTMLInputElement>('[name="shape"]');
const zoom = document.querySelector<HTMLInputElement>('#edit-zoom')!;
const margins = document.querySelector<HTMLInputElement>('#edit-margins')!;
const trim = document.querySelector<HTMLDivElement>('#edit-trim')!;
const [startSlider, endSlider] = trim.querySelectorAll('input');
const span = document.querySelector<HTMLParagraphElement>('#edit-span')!;
const [cancelButton, saveButton, downloadButton, resetButton] = panel.querySelectorAll('button');
const status = document.querySelector<HTMLParagraphElement>('#edit-status')!;

/* Each shape is drawn in a box 100 wide and high. */
const circle = new Path2D();
const rounded = new Path2D();
const star = new Path2D();

circle.arc(50, 50, 50, 0, Math.PI * 2);
rounded.roundRect(0, 0, 100, 100, 18);

for (let point = 0; point < 10; point++) {
  const angle = (point * Math.PI) / 5;
  const radius = point % 2 ? 22 : 52;

  star.lineTo(50 + radius * Math.sin(angle), 54 - radius * Math.cos(angle));
}

const SHAPES: Record<string, Path2D> = {
  square: new Path2D('M0 0H100V100H0Z'),
  rounded,
  circle,
  heart: new Path2D('M50 95C20 75 0 55 0 31C0 14 13 3 28 3C38 3 46 9 50 17C54 9 62 3 72 3C87 3 100 14 100 31C100 55 80 75 50 95Z'),
  star,
};

/* The file being edited. Its frames are read when it is opened. */
let open: { id: string; file: Blob; animation: Animation; bounds: ReturnType<typeof contentBounds>; still: boolean; save: (blob: Blob) => Promise<void> } | null = null;
let opening = '';
let stop = () => {};
let shown = 0;

/* How far the picture has been moved, as parts of the sticker's width and height. */
const moved = { x: 0, y: 0 };


/* =========================
   Reading and Drawing
   ========================= */

/* Reads the sticker's frames back, keeping the see-through parts. */
async function readFrames({ file, still }: SavedFile): Promise<Animation> {
  const reading = new OffscreenCanvas(1, 1);
  const context = reading.getContext('2d', { willReadFrequently: true })!;
  const animation: Animation = { width: 0, height: 0, durations: [], frames: [] };

  function keep(image: CanvasImageSource, width: number, height: number, duration: number) {
    Object.assign(reading, { width, height });
    context.drawImage(image, 0, 0);
    Object.assign(animation, { width, height });
    animation.frames.push(context.getImageData(0, 0, width, height));
    animation.durations.push(duration);
  }

  if (still) {
    const image = await createImageBitmap(file);

    keep(image, image.width, image.height, 0);
    image.close();
    return animation;
  }

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });

  try {
    const track = (await input.getPrimaryVideoTrack())!;

    for await (const frame of new CanvasSink(track, { alpha: true }).canvases()) {
      keep(frame.canvas, frame.canvas.width, frame.canvas.height, frame.duration);
    }
  } finally {
    input.dispose();
  }

  return animation;
}

const shape = () => [...shapes].find((choice) => choice.checked)!.value;

const isMoved = () => zoom.value !== '1' || moved.x !== 0 || moved.y !== 0;

/* The part of each frame that is used: all of it, or only what can be seen. */
const area = (frame: ImageData) => (margins.checked ? open!.bounds : { left: 0, top: 0, width: frame.width, height: frame.height });

/* Draws one frame as the sticker will look. A shape fills a whole sticker, and the picture covers it. */
function cut(target: HTMLCanvasElement | OffscreenCanvas, frame: ImageData) {
  const path = SHAPES[shape()];
  const from = area(frame);
  const side = Math.min(from.width, from.height);
  /* Without its margins, the picture grows to fill the sticker. */
  const size = path ? fitSize(side, side) : margins.checked ? fitSize(from.width, from.height) : frame;

  Object.assign(target, { width: size.width, height: size.height });

  const context = target.getContext('2d') as CanvasRenderingContext2D;

  /* An unchanged picture is copied as it is, so it loses nothing. */
  if (!path && !isMoved() && !margins.checked) {
    context.putImageData(frame, 0, 0);
    return context;
  }

  const whole = new OffscreenCanvas(from.width, from.height);

  whole.getContext('2d')!.putImageData(frame, -from.left, -from.top);
  context.imageSmoothingQuality = 'high';
  const at = place(from.width, from.height, size, Number(zoom.value), moved.x, moved.y);

  context.drawImage(whole, at.left, at.top, at.width, at.height);

  if (path) {
    context.globalCompositeOperation = 'destination-in';
    context.scale(size.width / 100, size.height / 100);
    context.fill(path);
  }

  return context;
}


/* =========================
   Editing
   ========================= */

/* The sliders count frames, so an untouched sticker keeps its exact length. */
const seconds = (slider: HTMLInputElement) => Number(slider.value) / TELEGRAM_VIDEO.fps;

const kept = (animation: Animation) => shorten(animation.durations, seconds(startSlider), seconds(endSlider) - seconds(startSlider));

/* The preview also marks where the sticker ends. The saved sticker has no line. */
function draw() {
  const context = cut(canvas, open!.animation.frames[shown]);
  const outline = new Path2D();

  outline.addPath(SHAPES[shape()] ?? SHAPES.square, new DOMMatrix().scale(canvas.width / 100, canvas.height / 100));
  context.resetTransform();
  context.fillStyle = context.strokeStyle = getComputedStyle(canvas).color;

  /* The tint goes behind the picture, so only the empty parts of the shape show it. */
  context.globalCompositeOperation = 'destination-over';
  context.globalAlpha = 0.2;
  context.fill(outline);

  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
  context.lineWidth = 8;
  context.setLineDash([16, 12]);
  context.stroke(outline);
}

/* Starts the preview again with the chosen part of the animation. */
function update() {
  const { animation, still } = open!;

  stop();
  span.textContent = `${seconds(startSlider).toFixed(1)} – ${seconds(endSlider).toFixed(1)} s`;
  stop = play(still ? [0] : kept(animation), (index) => {
    shown = index;
    draw();
  });
}

/* Moves the picture by screen pixels. It stops where it would leave the sticker. */
function move(x: number, y: number) {
  const from = area(open!.animation.frames[shown]);
  const at = place(from.width, from.height, canvas, Number(zoom.value), moved.x + x / canvas.clientWidth, moved.y + y / canvas.clientHeight);

  moved.x = (at.left - (canvas.width - at.width) / 2) / canvas.width;
  moved.y = (at.top - (canvas.height - at.height) / 2) / canvas.height;
  draw();
}

/* Puts everything back to how the sticker was opened. */
function reset() {
  shapes[0].checked = true;
  zoom.value = '1';
  margins.checked = false;
  moved.x = moved.y = 0;
  startSlider.value = '0';
  endSlider.value = endSlider.max;
  update();
}

function close() {
  stop();
  open = null;
  opening = '';
  panel.hidden = true;
}

/* The editor closes when its file is deleted. */
export function closeEditor(id: string) {
  if (opening === id) {
    close();
  }
}

export async function openEditor(file: SavedFile, save: (blob: Blob) => Promise<void>) {
  close();
  opening = file.id;

  const animation = await readFrames(file).catch(() => null);

  /* Another file may have been opened while this one was read. */
  if (opening !== file.id) {
    return;
  }

  panel.hidden = false;
  heading.textContent = file.name;
  status.textContent = animation ? '' : 'This sticker could not be opened.';
  status.classList.toggle('error', !animation);
  canvas.hidden = saveButton.hidden = downloadButton.hidden = resetButton.hidden = !animation;
  trim.hidden = !animation || file.still;

  if (animation) {
    const last = String(Math.max(1, Math.round(totalTime(animation.durations) * TELEGRAM_VIDEO.fps)));

    const bounds = contentBounds(animation.frames);

    /* There is nothing to remove when the picture reaches every edge. */
    margins.disabled = bounds.width === animation.width && bounds.height === animation.height;
    open = { id: file.id, file: file.file, animation, bounds, still: file.still, save };
    startSlider.max = endSlider.max = last;
    shown = 0;
    reset();
  }

  panel.scrollIntoView({ block: 'nearest' });
}

async function edited() {
  const { animation, still } = open!;

  if (still) {
    const picture = new OffscreenCanvas(1, 1);

    cut(picture, animation.frames[0]);
    return (await encodeStill(new File([await picture.convertToBlob({ type: 'image/png' })], 'edit.png'))).blob;
  }

  const durations = kept(animation);
  const target = new OffscreenCanvas(1, 1);
  const frames = animation.frames.map((frame) => cut(target, frame).getImageData(0, 0, target.width, target.height));

  return (await encodeSticker({ width: frames[0].width, height: frames[0].height, durations, frames })).blob;
}

const untouched = () => shape() === 'original' && !isMoved() && !margins.checked && (open!.still || (startSlider.value === '0' && endSlider.value === endSlider.max));

/* Downloads the sticker as it looks in the editor, whether or not it has been saved. */
async function download() {
  const { file, still } = open!;

  try {
    const link = document.createElement('a');

    link.href = URL.createObjectURL(untouched() ? file : await edited());
    link.download = still ? 'sticker.webp' : 'sticker.webm';
    link.click();
    URL.revokeObjectURL(link.href);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'The sticker could not be downloaded.';
    status.classList.add('error');
  }
}

async function save() {
  const editing = open!;

  if (untouched()) {
    return close();
  }

  saveButton.disabled = true;
  status.textContent = 'Saving…';
  status.classList.remove('error');

  try {
    await editing.save(await edited());

    if (open === editing) {
      close();
    }
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'The sticker could not be saved.';
    status.classList.add('error');
  } finally {
    saveButton.disabled = false;
  }
}

panel.addEventListener('input', (event) => {
  if (event.target !== startSlider && event.target !== endSlider) {
    return draw();
  }

  /* The start and end never cross. */
  if (event.target === startSlider) {
    endSlider.value = String(Math.max(Number(endSlider.value), Number(startSlider.value) + 3));
    startSlider.value = String(Math.min(Number(startSlider.value), Number(endSlider.value) - 3));
  } else {
    startSlider.value = String(Math.min(Number(startSlider.value), Number(endSlider.value) - 3));
    endSlider.value = String(Math.max(Number(endSlider.value), Number(startSlider.value) + 3));
  }

  update();
});
canvas.addEventListener('pointerdown', (event) => canvas.setPointerCapture(event.pointerId));
canvas.addEventListener('pointermove', (event) => {
  if (canvas.hasPointerCapture(event.pointerId)) {
    move(event.movementX, event.movementY);
  }
});
canvas.addEventListener('keydown', (event) => {
  const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[event.key];

  if (step) {
    event.preventDefault();
    move(step[0], step[1]);
  }
});
resetButton.addEventListener('click', reset);
cancelButton.addEventListener('click', close);
saveButton.addEventListener('click', save);
downloadButton.addEventListener('click', download);
