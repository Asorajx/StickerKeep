import { fitSize, INPUT, TELEGRAM_STILL } from '../shared/limits';

/* Resizes a still picture to sticker size. WebP keeps see-through parts, and quality drops until the file is small enough. */
export async function encodeStill(file: File) {
  if (file.size > INPUT.bytes) {
    throw new Error('This file is larger than 10 MB.');
  }

  const image = await createImageBitmap(file).catch(() => {
    throw new Error('This picture could not be read.');
  });

  if (Math.max(image.width, image.height) > INPUT.stillSide) {
    throw new Error(`This picture is larger than ${INPUT.stillSide} pixels.`);
  }

  const { width, height } = fitSize(image.width, image.height);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d')!;

  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  image.close();

  for (const quality of [1, 0.9, 0.8, 0.6, 0.4]) {
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality });

    if (blob.size <= TELEGRAM_STILL.bytes) {
      return { blob, width, height };
    }
  }

  throw new Error('This picture could not be made small enough.');
}
