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

/* Where a picture is drawn in the sticker. At zoom 1 it covers the box, and x and y move it by parts of the box. */
export function place(width: number, height: number, box: { width: number; height: number }, zoom: number, x: number, y: number) {
  const scale = Math.max(box.width / width, box.height / height) * zoom;
  const size = { width: width * scale, height: height * scale };

  /* It is never moved so far that it leaves the box. */
  const offset = (move: number, drawn: number, side: number) => {
    const limit = Math.max(drawn, side) / 2;

    return (side - drawn) / 2 + Math.min(limit, Math.max(-limit, move * side));
  };

  return { left: offset(x, size.width, box.width), top: offset(y, size.height, box.height), ...size };
}

/* The box holding everything that can be seen, in any frame. The whole picture when nothing can. */
/* Very faint pixels do not count, as video leaves some where the picture is empty. */
export function contentBounds(frames: { width: number; height: number; data: Uint8ClampedArray }[]) {
  const { width, height } = frames[0];
  let [left, top, right, bottom] = [width, height, -1, -1];

  for (const { data } of frames) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 16) {
          [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
        }
      }
    }
  }

  return right < 0 ? { left: 0, top: 0, width, height } : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

export const totalTime = (durations: number[]) => durations.reduce((sum, duration) => sum + duration, 0);

/* Measured in whole frames, as that is how long the sticker will be. */
export const isTooLong = (durations: number[]) => Math.round(totalTime(durations) * TELEGRAM_VIDEO.fps) > TELEGRAM_VIDEO.seconds * TELEGRAM_VIDEO.fps;

/* With a start, only that part of the animation is kept. Without one, all of it plays faster to fit the limit. */
/* Every frame stays in the list, and those cut off last no time. */
export function shorten(durations: number[], start?: number, length = TELEGRAM_VIDEO.seconds) {
  if (start === undefined) {
    const speed = TELEGRAM_VIDEO.seconds / totalTime(durations);

    return durations.map((duration) => duration * speed);
  }

  let from = 0;

  return durations.map((duration) => {
    const kept = Math.max(0, Math.min(from + duration, start + length) - Math.max(from, start));

    from += duration;
    return kept;
  });
}

/* Places source frames on a 30 per second grid. Durations are in seconds. */
export function planFrames(durations: number[]) {
  const total = totalTime(durations);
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
