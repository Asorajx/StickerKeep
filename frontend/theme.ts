/* The page follows the system's theme until one is picked here. The pick is remembered in this browser. */
/* The sun shows in the dark theme and the moon in the light one, as each is where a click leads. */
const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((angle) => `<path d="${angle % 90 ? 'M13.8 7 16 3 18.2 7Z' : 'M13 7.4 16 0.8 19 7.4Z'}" transform="rotate(${angle} 16 16)"/>`).join('');
const icons = `
<svg class="sun" viewBox="0 0 32 32" aria-hidden="true">
  <g class="rays">${rays}</g>
  <circle class="face" cx="16" cy="16" r="7.8"/>
  <path class="eyes" d="M13.3 14.4v.6M18.7 14.4v.6"/>
  <path class="smile" d="M12.8 17.8q3.2 3.4 6.4 0"/>
</svg>
<svg class="moon" viewBox="0 0 32 32" aria-hidden="true">
  <path class="face" d="M17.5 3.5a12.5 12.5 0 1 0 11 18.2 10 10 0 0 1-11-18.2Z"/>
  <path class="eyes" d="M6.8 16.6q1.7 1.8 3.4 0"/>
  <path class="smile" d="M10.6 21.4q2 2 3.9.3"/>
  <path class="star" d="m25 4 1.4 3.6L30 9l-3.6 1.4L25 14l-1.4-3.6L20 9l3.6-1.4Z"/>
</svg>`;

const toggle = document.querySelector<HTMLButtonElement>('#theme')!;
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);

function show() {
  toggle.setAttribute('aria-pressed', String(isDark()));
}

/* Storage can be blocked, and then the pick simply lasts until the page is closed. */
try {
  const saved = localStorage.getItem('theme');

  if (saved === 'light' || saved === 'dark') {
    root.dataset.theme = saved;
  }
} catch {}

toggle.innerHTML = icons;

toggle.addEventListener('click', () => {
  toggle.classList.add('switched');
  root.dataset.theme = isDark() ? 'light' : 'dark';
  show();

  try {
    localStorage.setItem('theme', root.dataset.theme);
  } catch {}
});

systemDark.addEventListener('change', show);
show();
