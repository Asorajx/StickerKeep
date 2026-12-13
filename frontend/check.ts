import { BlobSource, CanvasSink, EncodedPacketSink, Input, WEBM } from 'mediabunny';
import type { Animation } from './decode';
import type { planFrames } from '../shared/limits';

/* Reads the finished sticker back and compares it with the source frames. */
export async function checkSticker(blob: Blob, animation: Animation, plan: ReturnType<typeof planFrames>) {
  const input = new Input({ source: new BlobSource(blob), formats: [WEBM] });

  try {
    const video = (await input.getPrimaryVideoTrack())!;
    let packets = 0;

    for await (const _packet of new EncodedPacketSink(video).packets()) {
      packets++;
    }

    let frame = 0;
    let alphaError = 0;
    let colourError = 0;
    let visible = 0;
    let softPixels = 0;

    for await (const { canvas } of new CanvasSink(video, { alpha: true }).canvases()) {
      const output = (canvas as OffscreenCanvas).getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      const source = animation.frames[plan[frame++].index].data;

      for (let i = 0; i < source.length; i += 4) {
        alphaError += Math.abs(source[i + 3] - output[i + 3]);

        if (source[i + 3] > 0 && source[i + 3] < 255) {
          softPixels++;
        }

        if (source[i + 3] === 255) {
          for (let channel = 0; channel < 3; channel++) {
            colourError += Math.abs(source[i + channel] - output[i + channel]);
          }

          visible++;
        }
      }
    }

    return {
      codec: await video.getCodec(),
      width: await video.getDisplayWidth(),
      height: await video.getDisplayHeight(),
      seconds: Number((await video.computeDuration()).toFixed(3)),
      frames: packets,
      audioTracks: (await input.getAudioTracks()).length,
      transparent: await video.canBeTransparent(),
      bytes: blob.size,
      softEdgePixels: softPixels,
      /* Average difference on a 0 to 255 scale, where 0 is identical. */
      alphaError: Number((alphaError / (frame * animation.width * animation.height)).toFixed(2)),
      colourError: Number((colourError / Math.max(1, visible * 3)).toFixed(2)),
    };
  } finally {
    input.dispose();
  }
}
