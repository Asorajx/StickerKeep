import { createKeepi } from './keepi';

const stage = document.querySelector<HTMLElement>('#stage')!;
const label = document.querySelector<HTMLElement>('#state')!;
const big = createKeepi(stage, 20_000);
const both = [big, createKeepi(document.querySelector('#small')!, 20_000)];
const each = (action: (keepi: (typeof both)[number]) => void) => both.forEach(action);

/* Held moods and jobs are ended here after a few seconds, as the app would end them. */
let timer: ReturnType<typeof setTimeout>;
let jobs: (() => void)[] = [];

function release() {
  clearTimeout(timer);
  jobs.splice(0).forEach((done) => done());
  each((keepi) => (keepi.hold('curious', false), keepi.hold('excited', false)));
}

function forAWhile(start: () => void) {
  release();
  start();
  timer = setTimeout(release, 3500);
}

const work = () => each((keepi) => jobs.push(keepi.start()));

const moods: Record<string, () => void> = {
  Idle: () => (release(), each((keepi) => (keepi.wake(), keepi.stayUp()))),
  Curious: () => forAWhile(() => each((keepi) => (keepi.wake(), keepi.hold('curious', true)))),
  Excited: () => forAWhile(() => each((keepi) => keepi.hold('excited', true))),
  Processing: () => forAWhile(work),
  Celebrating: () => (release(), each((keepi) => keepi.react('celebrating'))),
  Confused: () => (release(), each((keepi) => keepi.react('confused'))),
  Sleeping: () => (release(), each((keepi) => keepi.sleep())),
  Annoyed: () => (release(), each((keepi) => keepi.react('annoyed'))),
  Startled: () => (release(), each((keepi) => keepi.react('startled'))),
};

const events: Record<string, () => void> = {
  'Page opened': () => each((keepi) => keepi.react('waking')),
  'Start a job': work,
  'Finish a job': () => jobs.splice(0, both.length).forEach((done) => done()),
  'Sticker imported': () => each((keepi) => keepi.react('celebrating')),
  'Added to pack': () => each((keepi) => keepi.react('happy')),
  Duplicate: () => each((keepi) => keepi.react('annoyed')),
  Error: () => each((keepi) => keepi.react('confused')),
  'Pack published': () => each((keepi) => keepi.react('published')),
};

function buttons(id: string, actions: Record<string, () => void>) {
  document.querySelector(id)!.append(
    ...Object.entries(actions).map(([name, action]) => {
      const button = document.createElement('button');

      Object.assign(button, { type: 'button', textContent: name, onclick: action });
      return button;
    }),
  );
}

buttons('#moods', moods);
buttons('#events', events);

/* Shows the mood's name under the large mascot. */
const svg = stage.querySelector('svg')!;
const name = () => (label.textContent = svg.dataset.state!);

new MutationObserver(name).observe(svg, { attributeFilter: ['data-state'] });
name();

const pickers = document.querySelectorAll<HTMLInputElement>('[data-colour]');
const root = document.documentElement.style;

pickers.forEach((picker) => picker.addEventListener('input', () => root.setProperty(`--keepi-${picker.dataset.colour}`, picker.value)));
document.querySelector('#reset')!.addEventListener('click', () =>
  pickers.forEach((picker) => {
    picker.value = picker.defaultValue;
    root.removeProperty(`--keepi-${picker.dataset.colour}`);
  }),
);

document.querySelector<HTMLInputElement>('#size')!.addEventListener('input', (event) => {
  stage.style.setProperty('--keepi-size', `${(event.target as HTMLInputElement).value}px`);
});
stage.style.setProperty('--keepi-size', '200px');

/* A file dropped here would otherwise replace the page. */
window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => event.preventDefault());
