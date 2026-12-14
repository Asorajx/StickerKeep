/* The page follows the system's theme until one is picked here. The pick is remembered in this browser. */
import './effects';
import './vendor/sakuga-toggle.js';

/* The switch is on in the dark theme. */
const toggle = document.querySelector<HTMLElement & { checked: boolean }>('#theme')!;
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);
const show = () => toggle.toggleAttribute('checked', isDark());

/* Storage can be blocked, and then the pick simply lasts until the page is closed. */
try {
  const saved = localStorage.getItem('theme');

  if (saved === 'light' || saved === 'dark') {
    root.dataset.theme = saved;
  }
} catch {}

toggle.addEventListener('change', () => {
  root.dataset.theme = toggle.checked ? 'dark' : 'light';

  try {
    localStorage.setItem('theme', root.dataset.theme);
  } catch {}
});

systemDark.addEventListener('change', show);
show();
