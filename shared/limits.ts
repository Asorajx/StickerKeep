/* =========================
   Limits
   ========================= */

/* Telegram's rules for video stickers. */
export const TELEGRAM_VIDEO = {
  side: 512,
  fps: 30,
  seconds: 3,
  bytes: 256_000,
};

/* Telegram's size limit for a still sticker. */
export const TELEGRAM_STILL = {
  bytes: 512_000,
};

/* Caps on incoming files, so a huge or broken file cannot freeze the page. */
export const INPUT = {
  bytes: 10_000_000,
  side: 2048,
  /* A single picture can be larger, such as a photo. */
  stillSide: 8192,
  frames: 300,
};

export function checkSize(file: Blob) {
  if (file.size > INPUT.bytes) {
    throw new Error('This file is larger than 10 MB.');
  }
}


/* =========================
   Size and Timing
   ========================= */

/* Makes the longer side exactly 512 and keeps the shape. */
export function fitSize(width: number, height: number) {
  const scale = TELEGRAM_VIDEO.side / Math.max(width, height);

  /* Sides must be even, or encoding a transparent video never finishes. */
  const even = (length: number) => Math.max(2, Math.round((length * scale) / 2) * 2);

  return { width: even(width), height: even(height) };
}

/* Places source frames on a 30 per second grid. Durations are in seconds. */
export function planFrames(durations: number[]) {
  const total = durations.reduce((sum, duration) => sum + duration, 0);
  const slots = Math.max(1, Math.round(total * TELEGRAM_VIDEO.fps));
  const frames: { index: number; start: number; duration: number }[] = [];
  let index = 0;
  let end = durations[0];

  for (let slot = 0; slot < slots; slot++) {
    /* Show whichever source frame is on screen in the middle of this slot. */
    const time = (slot + 0.5) / TELEGRAM_VIDEO.fps;

    while (time >= end && index < durations.length - 1) {
      end += durations[++index];
    }

    const last = frames.at(-1);

    if (last?.index === index) {
      last.duration += 1 / TELEGRAM_VIDEO.fps;
    } else {
      frames.push({ index, start: slot / TELEGRAM_VIDEO.fps, duration: 1 / TELEGRAM_VIDEO.fps });
    }
  }

  return frames;
}
