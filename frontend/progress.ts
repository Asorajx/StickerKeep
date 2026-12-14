import './effects';
import './vendor/sakuga-progress.js';

type Bar = HTMLElement & { set(value: number): void };

/* The bar stands before the given element while something runs, or in its place. */
export function showProgress(label: string, anchor: HTMLElement, instead = false) {
  anchor.parentElement!.querySelector('sakuga-progress')?.remove();

  const bar = document.createElement('sakuga-progress') as Bar;

  bar.setAttribute('label', label);

  /* It takes the size of what it stands in for. */
  bar.classList.toggle('compact', anchor.hasAttribute('compact'));
  anchor.before(bar);
  anchor.hidden = instead;

  /* A bar that a newer one has replaced leaves the page as it is. */
  const remove = () => {
    if (bar.isConnected) {
      bar.remove();
      anchor.hidden = false;
    }
  };

  return {
    set: (done: number, total: number) => bar.set(done / total),
    /* It stays for a moment after filling up. */
    finish() {
      bar.addEventListener('sakuga:done', () => setTimeout(remove, 1500), { once: true });
      bar.set(1);
    },
    stop: remove,
  };
}
