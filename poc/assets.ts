/* Makes the original still and TGS test stickers. Run once: node poc/assets.ts */
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync, gzipSync } from 'node:zlib';

function chunk(type: string, data: Uint8Array) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  const check = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  check.writeUInt32BE(crc32(body));

  return Buffer.concat([length, body, check]);
}

/* A coloured disc with a soft edge on a transparent background. */
function png(colour: number[]) {
  const side = 512;
  const rows = Buffer.alloc(side * (side * 4 + 1));

  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const alpha = Math.max(0, Math.min(255, (220 - Math.hypot(x - 256, y - 256)) * 6));
      rows.set([...colour, alpha], y * (side * 4 + 1) + 1 + x * 4);
    }
  }

  const header = Buffer.from([0, 0, 2, 0, 0, 0, 2, 0, 8, 6, 0, 0, 0]);

  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* A one second Lottie drawing of a disc moving from side to side. */
function tgs() {
  const fixed = (k: unknown) => ({ a: 0, k });
  const ease = { i: { x: 0.5, y: 0.5 }, o: { x: 0.5, y: 0.5 } };
  const left = [160, 256, 0];
  const right = [352, 256, 0];
  const lottie = {
    tgs: 1,
    v: '5.5.2',
    fr: 60,
    ip: 0,
    op: 60,
    w: 512,
    h: 512,
    layers: [
      {
        ind: 1,
        ty: 4,
        ip: 0,
        op: 60,
        st: 0,
        ks: {
          o: fixed(100),
          r: fixed(0),
          a: fixed([0, 0, 0]),
          s: fixed([100, 100, 100]),
          p: { a: 1, k: [{ t: 0, s: left, e: right, ...ease }, { t: 30, s: right, e: left, ...ease }, { t: 60, s: left }] },
        },
        shapes: [
          {
            ty: 'gr',
            it: [
              { ty: 'el', p: fixed([0, 0]), s: fixed([200, 200]) },
              { ty: 'fl', c: fixed([0.2, 0.5, 0.9, 1]), o: fixed(100) },
              { ty: 'tr', p: fixed([0, 0]), a: fixed([0, 0]), s: fixed([100, 100]), r: fixed(0), o: fixed(100) },
            ],
          },
        ],
      },
    ],
  };

  return gzipSync(JSON.stringify(lottie));
}

const save = (name: string, data: Uint8Array) => writeFileSync(new URL(`assets/${name}`, import.meta.url), data);

save('red.png', png([220, 50, 60]));
save('green.png', png([30, 160, 90]));
save('yellow.png', png([235, 180, 30]));
save('blue.png', png([40, 120, 220]));
save('moving.tgs', tgs());
