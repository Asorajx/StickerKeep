import { detectType } from '../shared/format';
import { INPUT, fitSize } from '../shared/limits';

export interface Animation {
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  durations: number[];
  frames: ImageData[];
}

/* Reads every frame of an animated WebP, already resized for the sticker. */
export async function decodeWebp(file: Blob): Promise<Animation> {
  if (!('ImageDecoder' in window) || !('VideoEncoder' in window)) {
    throw new Error('This browser is not supported. Use a recent Chrome or Edge.');
  }

  if (file.size > INPUT.bytes) {
    throw new Error('This file is larger than 10 MB.');
  }

  const data = new Uint8Array(await file.arrayBuffer());

  if (detectType(data) !== 'image/webp') {
    throw new Error('This is not a WebP file.');
  }

  const decoder = new ImageDecoder({ data, type: 'image/webp' });

  try {
    /* The frame count is only reliable once both of these finish. */
    await decoder.completed;
    await decoder.tracks.ready;

    const count = decoder.tracks.selectedTrack?.frameCount ?? 0;

    if (count < 2) {
      throw new Error('This WebP is not animated.');
    }

    if (count > INPUT.frames) {
      throw new Error(`This file has more than ${INPUT.frames} frames.`);
    }

    const animation: Animation = { width: 0, height: 0, sourceWidth: 0, sourceHeight: 0, durations: [], frames: [] };
    let context: OffscreenCanvasRenderingContext2D | undefined;

    for (let index = 0; index < count; index++) {
      const { image } = await decoder.decode({ frameIndex: index });

      if (!context) {
        if (Math.max(image.displayWidth, image.displayHeight) > INPUT.side) {
          image.close();
          throw new Error(`This image is larger than ${INPUT.side} pixels.`);
        }

        Object.assign(animation, fitSize(image.displayWidth, image.displayHeight));
        animation.sourceWidth = image.displayWidth;
        animation.sourceHeight = image.displayHeight;
        context = new OffscreenCanvas(animation.width, animation.height).getContext('2d', { willReadFrequently: true })!;
        context.imageSmoothingQuality = 'high';
      }

      context.clearRect(0, 0, animation.width, animation.height);
      context.drawImage(image, 0, 0, animation.width, animation.height);
      animation.frames.push(context.getImageData(0, 0, animation.width, animation.height));

      /* Decoder times are in microseconds. */
      animation.durations.push((image.duration ?? 0) / 1_000_000);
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
