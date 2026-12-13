import { BlobSource, CanvasSink, Input, WEBM } from 'mediabunny';
import { detectType } from '../shared/format';
import { INPUT, checkSize, fitSize } from '../shared/limits';

export interface Animation {
  width: number;
  height: number;
  durations: number[];
  frames: ImageData[];
}

function checkFile(file: Blob) {
  if (!('ImageDecoder' in window) || !('VideoEncoder' in window)) {
    throw new Error('This browser is not supported. Use a recent Chrome or Edge.');
  }

  checkSize(file);
}

/* Reads every frame of an animated WebP or GIF, already resized for the sticker. A file with one frame gives nothing. */
export async function decodeImage(file: Blob): Promise<Animation | null> {
  checkFile(file);

  const data = new Uint8Array(await file.arrayBuffer());

  const type = detectType(data);

  if (type !== 'image/webp' && type !== 'image/gif') {
    throw new Error('This is not a WebP or GIF file.');
  }

  const decoder = new ImageDecoder({ data, type });

  try {
    /* The frame count is only reliable once both of these finish. */
    await decoder.completed;
    await decoder.tracks.ready;

    const count = decoder.tracks.selectedTrack?.frameCount ?? 0;

    if (count < 2) {
      return null;
    }

    if (count > INPUT.frames) {
      throw new Error(`This file has more than ${INPUT.frames} frames.`);
    }

    const animation: Animation = { width: 0, height: 0, durations: [], frames: [] };
    let context: OffscreenCanvasRenderingContext2D | undefined;

    for (let index = 0; index < count; index++) {
      const { image } = await decoder.decode({ frameIndex: index });

      if (!context) {
        if (Math.max(image.displayWidth, image.displayHeight) > INPUT.side) {
          image.close();
          throw new Error(`This image is larger than ${INPUT.side} pixels.`);
        }

        Object.assign(animation, fitSize(image.displayWidth, image.displayHeight));
        context = new OffscreenCanvas(animation.width, animation.height).getContext('2d', { willReadFrequently: true })!;
        context.imageSmoothingQuality = 'high';
      }

      context.clearRect(0, 0, animation.width, animation.height);
      context.drawImage(image, 0, 0, animation.width, animation.height);
      animation.frames.push(context.getImageData(0, 0, animation.width, animation.height));

      /* Decoder times are in microseconds. */
      const duration = (image.duration ?? 0) / 1_000_000;

      /* Browsers show a GIF frame with almost no delay for a tenth of a second. */
      animation.durations.push(type === 'image/gif' && duration < 0.02 ? 0.1 : duration);
      image.close();
    }

    if (animation.durations.every((duration) => duration === 0)) {
      throw new Error('This file has no frame timing.');
    }

    return animation;
  } finally {
    decoder.close();
  }
}

/* The same for a WebM video. Any sound is left behind. */
export async function decodeWebm(file: Blob): Promise<Animation> {
  checkFile(file);

  const input = new Input({ source: new BlobSource(file), formats: [WEBM] });

  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null);

    if (!track || !(await track.canDecode())) {
      throw new Error('This video could not be read.');
    }

    const [width, height] = [await track.getDisplayWidth(), await track.getDisplayHeight()];

    if (Math.max(width, height) > INPUT.side) {
      throw new Error(`This video is larger than ${INPUT.side} pixels.`);
    }

    const size = fitSize(width, height);
    const animation: Animation = { ...size, durations: [], frames: [] };
    const context = new OffscreenCanvas(size.width, size.height).getContext('2d', { willReadFrequently: true })!;

    for await (const { canvas, duration } of new CanvasSink(track, { ...size, fit: 'fill', alpha: true }).canvases()) {
      if (animation.frames.length === INPUT.frames) {
        throw new Error(`This video has more than ${INPUT.frames} frames.`);
      }

      context.clearRect(0, 0, size.width, size.height);
      context.drawImage(canvas, 0, 0);
      animation.frames.push(context.getImageData(0, 0, size.width, size.height));
      animation.durations.push(duration);
    }

    if (animation.durations.every((duration) => duration === 0)) {
      throw new Error('This file has no frame timing.');
    }

    return animation;
  } finally {
    input.dispose();
  }
}
