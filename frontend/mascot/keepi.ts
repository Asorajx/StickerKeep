import drawing from '../../assets/icons/keepi.svg?raw';

/* How long each passing reaction lasts, in milliseconds. */
export const REACTIONS = {
  waking: 1200,
  happy: 700,
  celebrating: 1800,
  published: 3200,
  confused: 2400,
  annoyed: 900,
  startled: 900,
};

export type Reaction = keyof typeof REACTIONS;
export type Held = 'curious' | 'excited';
export type KeepiState = Reaction | Held | 'idle' | 'processing' | 'sleeping';


/* =========================
   Mood
   ========================= */

/* Decides which single mood shows. A reaction comes first, then whatever is still going on. */
export function createMood(show: (state: KeepiState) => void, sleepAfter = 60_000) {
  const held = new Set<Held>();
  let reaction: Reaction | null = null;
  let jobs = 0;
  let asleep = false;
  let reactionTimer: ReturnType<typeof setTimeout>;
  let sleepTimer: ReturnType<typeof setTimeout>;

  const state = (): KeepiState =>
    reaction ?? (held.has('excited') ? 'excited' : jobs ? 'processing' : asleep ? 'sleeping' : held.has('curious') ? 'curious' : 'idle');
  const update = () => show(state());

  /* Any activity puts sleep off again. */
  function stayUp() {
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(sleep, sleepAfter);
  }

  function sleep() {
    if (!jobs && !held.has('excited')) {
      clearTimeout(reactionTimer);
      reaction = null;
      asleep = true;
      update();
    } else {
      stayUp();
    }
  }

  /* A new reaction replaces the last one and starts from the beginning. */
  function react(next: Reaction) {
    asleep = false;
    clearTimeout(reactionTimer);
    reaction = null;
    update();
    reaction = next;
    reactionTimer = setTimeout(() => {
      reaction = null;
      update();
    }, REACTIONS[next]);
    stayUp();
    update();
  }

  stayUp();
  update();

  return {
    react,
    sleep,
    stayUp,
    wake: () => asleep && react('waking'),
    poke: () => react(asleep ? 'startled' : 'happy'),
    /* Noticing the pointer does not wake Keepi, so a sleeping one can still be clicked and startled. */
    hold(name: Held, on: boolean) {
      if (on) {
        held.add(name);
        asleep &&= name === 'curious';
      } else {
        held.delete(name);
      }

      update();
    },
    /* Jobs are counted, so one finishing does not hide another that is still running. */
    start() {
      let done = false;

      jobs++;
      asleep = false;
      reaction = null;
      clearTimeout(reactionTimer);
      stayUp();
      update();

      return () => {
        if (!done) {
          done = true;
          jobs--;
          stayUp();
          update();
        }
      };
    },
    destroy() {
      clearTimeout(reactionTimer);
      clearTimeout(sleepTimer);
    },
  };
}


/* =========================
   Mascot
   ========================= */

/* How close the pointer must be before Keepi notices it, and how far the eyes can move. */
const NOTICE_PIXELS = 220;
const LOOK_UNITS = 7;

/* Draws Keepi inside the given element and watches the page around it. */
export function createKeepi(host: Element, sleepAfter?: number) {
  /* Only this project's own drawing is added as markup. */
  host.innerHTML = drawing;

  const svg = host.querySelector<SVGSVGElement>('svg')!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const { signal } = listeners;
  let blinkTimer: ReturnType<typeof setTimeout>;
  let dragTimer: ReturnType<typeof setTimeout>;

  const mood = createMood((state) => {
    if (svg.dataset.state !== state) {
      svg.dataset.state = state;
      /* Reading the size restarts an animation that is played twice in a row. */
      svg.getBoundingClientRect();
    }
  }, sleepAfter);

  function look(x: number, y: number) {
    svg.style.setProperty('--keepi-look-x', `${x}px`);
    svg.style.setProperty('--keepi-look-y', `${y}px`);
  }

  function blink() {
    blinkTimer = setTimeout(
      () => {
        svg.classList.toggle('blink', !calm.matches);
        blinkTimer = setTimeout(() => {
          svg.classList.remove('blink');
          blink();
        }, 140);
      },
      2500 + Math.random() * 3500,
    );
  }

  window.addEventListener(
    'pointermove',
    (event) => {
      const box = svg.getBoundingClientRect();
      const x = event.clientX - (box.left + box.width / 2);
      const y = event.clientY - (box.top + box.height / 2);
      const distance = Math.hypot(x, y);
      const near = distance < NOTICE_PIXELS && !calm.matches;
      const reach = near ? LOOK_UNITS / Math.max(distance, 60) : 0;

      mood.stayUp();
      look(x * reach, y * reach);
      mood.hold('curious', near);
    },
    { signal },
  );

  /* A file held over the page. The browser repeats this event, so silence means it has left. */
  window.addEventListener(
    'dragover',
    (event) => {
      if (event.dataTransfer?.types.includes('Files')) {
        mood.hold('excited', true);
        clearTimeout(dragTimer);
        dragTimer = setTimeout(() => mood.hold('excited', false), 200);
      }
    },
    { signal },
  );
  window.addEventListener(
    'drop',
    () => {
      clearTimeout(dragTimer);
      mood.hold('excited', false);
    },
    { signal },
  );

  /* Using the page wakes Keepi gently. Clicking Keepi itself while asleep startles it. */
  window.addEventListener('keydown', () => (mood.wake(), mood.stayUp()), { signal });
  window.addEventListener('pointerdown', (event) => !svg.contains(event.target as Node) && (mood.wake(), mood.stayUp()), { signal });
  svg.addEventListener('click', () => mood.poke(), { signal });

  mood.react('waking');
  blink();

  return {
    ...mood,
    destroy() {
      listeners.abort();
      clearTimeout(blinkTimer);
      clearTimeout(dragTimer);
      mood.destroy();
      host.replaceChildren();
    },
  };
}
