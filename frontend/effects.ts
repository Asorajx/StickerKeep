import './vendor/sakuga-button.js';
import './vendor/sakuga-pon.js';

/* One number sets how big the drawn effects are. 1 is the library's own size. */
type Look = Record<string, number | string>;

const { SakugaFX } = window as unknown as {
  SakugaFX: {
    tune: { fxScale: number };
    calm: boolean;
    g: CanvasRenderingContext2D;
    add(life: number, draw: () => void): void;
    burst(x: number, y: number, look: Look): void;
    shards(x: number, y: number, look: Look): void;
    puff(x: number, y: number, look: Look): void;
    sfx(word: string, x: number, y: number, look: Look): void;
    kira(x: number, y: number, look: Look): void;
  };
};

SakugaFX.tune.fxScale = 0.6;

/* Where the button is on the page. */
function spot(button: Element) {
  const box = button.getBoundingClientRect();

  return { left: box.left + scrollX, top: box.top + scrollY, width: box.width, height: box.height };
}

/* The middle of an element on the page. */
function middle(element: Element) {
  const { left, top, width, height } = spot(element);

  return { x: left + width / 2, y: top + height / 2, width, height };
}

/* A tile squashes and stretches when it is picked. */
export function squash(tile: Element) {
  if (!SakugaFX.calm) {
    tile.animate([{ scale: '1' }, { scale: '1.12 0.88', offset: 0.3 }, { scale: '0.94 1.08', offset: 0.6 }, { scale: '1' }], { duration: 200 });
  }
}

/* A new sticker drops into its place in the pack. */
export function land(item: Element) {
  if (!SakugaFX.calm) {
    item.animate([{ opacity: 0, translate: '0 -1.5rem', scale: '0.7' }, { opacity: 1, translate: '0 0.2rem', scale: '1.05', offset: 0.7 }, {}], { duration: 240, easing: 'ease-out' });
  }
}

/* An imported pack arrives with a burst. */
export function impact(heading: Element) {
  const { x, y } = middle(heading);

  SakugaFX.burst(x, y, { r: 70, spikes: 17, life: 0.5 });
  SakugaFX.shards(x, y, { n: 10, speed: 240, size: 8, life: 0.8, arc: 6.28, grav: 300 });
}

let popped = 0;

/* A sticker lands in the pack. Quick picks share one word, so they do not pile up. */
export function pop(tile: Element) {
  const { x, y, height } = middle(tile);

  if (performance.now() - popped < 500) {
    return;
  }

  popped = performance.now();
  SakugaFX.sfx('pon', x, y - height / 2, { size: 90, rot: -0.1, life: 0.5 });
}

/* A sticker leaves in a puff of smoke. */
export function smoke(tile: Element) {
  const { x, y, width } = middle(tile);

  for (const side of [-1, 1]) {
    SakugaFX.puff(x + (side * width) / 4, y, { size: width / 7, n: 5, vx: side * 40, vy: -20, life: 0.6 });
  }
}

/* A pack is saved with a few sparkles. */
export function sparkle(button: Element) {
  const { x, y, width } = middle(button);

  for (const [dx, dy, size] of [[-0.7, -0.6, 12], [0.8, -0.8, 18], [0.9, 0.5, 9]]) {
    SakugaFX.kira(x + dx * width, y + dy * 36, { r: size, life: 0.8 });
  }
}

function burst({ left, top, width, height }: ReturnType<typeof spot>) {
  const x = left + width / 2;
  const y = top + height / 2;
  const reach = Math.max(36, Math.min(width, 98));

  SakugaFX.burst(x, y, { r: reach, spikes: 17, life: 0.48 });
  SakugaFX.shards(x, y, { n: 8, speed: reach * 2.5, size: 8, life: 0.9, arc: 6.28, grav: 300 });

  /* The button's own space is cleared, so the burst and shards look like they are behind it. */
  SakugaFX.add(0.9, () => SakugaFX.g.clearRect(left, top, width, height));

  for (const [dx, dy] of [[-1, -0.5], [1, -1], [-1, 0.9], [1, 1]]) {
    SakugaFX.puff(x + dx * (width / 2 + 6), y + (dy * height) / 2, { size: reach / 7, n: 5, vx: (dx * reach) / 2, vy: dy * 30 - 6, life: 0.85 });
  }

  /* The lettering only fits beside the wider buttons. */
  if (width > 60) {
    SakugaFX.sfx('don', x + 10, top - 40, { size: 130, rot: -0.12, life: 1.05 });
  }
}

/* The button itself squashes flat, flashes, then springs up tall. */
function bounce(button: Element) {
  if (SakugaFX.calm) {
    return;
  }

  const style = getComputedStyle(button);

  button.animate(
    [
      { transform: 'scale(1.18, 0.6)', background: style.color, color: 'var(--surface)' },
      { transform: 'scale(0.92, 1.2) rotate(-4deg)', offset: 0.45 },
      { transform: 'scale(1.05, 0.95) rotate(1deg)', offset: 0.75 },
      { transform: 'none' },
    ],
    { duration: 420, easing: 'ease-out' },
  );
}

const PRESSABLE = 'button.primary';

/* The main buttons burst when pressed. Stickers have effects of their own. */
/* It listens first, so a button is measured before its click hides or removes it. */
document.addEventListener(
  'click',
  (event) => {
    const button = (event.target as Element).closest(PRESSABLE);

    if (!button) {
      return;
    }

    const before = spot(button);

    /* A click can move its button, or swap another into its place, so it is found again once the page has changed. */
    requestAnimationFrame(() => {
      const x = before.left + before.width / 2 - scrollX;
      const y = before.top + before.height / 2 - scrollY;
      const now = button.getClientRects().length ? button : document.elementFromPoint(x, y)?.closest(PRESSABLE);

      burst(now ? spot(now) : before);

      if (now) {
        bounce(now);
      }
    });
  },
  true,
);
