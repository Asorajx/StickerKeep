import './vendor/sakuga-button.js';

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
  };
};

SakugaFX.tune.fxScale = 0.6;

/* Where the button is on the page. The file box is bigger than the button inside it. */
function spot(button: Element) {
  const box = button.getBoundingClientRect();

  if (!(button instanceof HTMLInputElement)) {
    return { left: box.left + scrollX, top: box.top + scrollY, width: box.width, height: box.height };
  }

  const style = getComputedStyle(button);
  const inner = getComputedStyle(button, '::file-selector-button');
  const width = parseFloat(inner.width) || 100;
  const height = parseFloat(inner.height) || 36;

  return {
    left: box.left + scrollX + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
    top: box.top + scrollY + (box.height - height) / 2,
    width,
    height,
  };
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
  if (button instanceof HTMLInputElement || SakugaFX.calm) {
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

const PRESSABLE = 'button:not([data-id], #theme), input[type="file"]';

/* Every button bursts when pressed. Stickers and the theme button have effects of their own. */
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
