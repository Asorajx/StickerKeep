import { BufferTarget, CanvasSource, Output, Quality, WebMOutputFormat } from 'mediabunny';
import type { Animation } from './decode';
import { TELEGRAM_VIDEO, planFrames } from '../shared/limits';

type Plan = ReturnType<typeof planFrames>;

async function encodeOnce(animation: Animation, plan: Plan, bitrate: number) {
  const canvas = new OffscreenCanvas(animation.width, animation.height);
  const context = canvas.getContext('2d')!;
  const target = new BufferTarget();
  const output = new Output({ format: new WebMOutputFormat(), target });
  const source = new CanvasSource(canvas, {
    codec: 'vp9',
    alpha: 'keep',
    quality: new Quality({ bitrate }),
    keyFrameInterval: TELEGRAM_VIDEO.seconds,
  });

  output.addVideoTrack(source, { frameRate: TELEGRAM_VIDEO.fps });
  await output.start();

  for (const frame of plan) {
    context.putImageData(animation.frames[frame.index], 0, 0);
    await source.add(frame.start, frame.duration);
  }

  await output.finalize();

  return new Blob([target.buffer!], { type: 'video/webm' });
}

/* Lowers the bitrate until the file fits Telegram's size limit. */
export async function encodeSticker(animation: Animation) {
  const plan = planFrames(animation.durations);
  const seconds = plan.reduce((sum, frame) => sum + frame.duration, 0);

  /* shortcut: longer files are rejected, add the trim or speed up choice before release. */
  if (seconds > TELEGRAM_VIDEO.seconds + 0.001) {
    throw new Error(`This animation is ${seconds.toFixed(1)} seconds long. The limit is 3 seconds.`);
  }

  let bitrate = (TELEGRAM_VIDEO.bytes * 8) / seconds;
  let smallest = Infinity;

  for (let attempt = 1; attempt <= 8; attempt++) {
    const blob = await encodeOnce(animation, plan, Math.round(bitrate));

    if (blob.size <= TELEGRAM_VIDEO.bytes) {
      return { blob, plan, seconds, attempt };
    }

    smallest = Math.min(smallest, blob.size);

    /* The encoder rejects a bitrate of zero, so stop at a low floor. */
    bitrate = Math.max(10_000, bitrate * (TELEGRAM_VIDEO.bytes / blob.size) * 0.9);
  }

  throw new Error(`This animation could not be made small enough. The smallest was ${Math.round(smallest / 1000)} KB.`);
}
