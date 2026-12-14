/* The import section's two sizes, and the editor that covers the page on a small screen. */
export {};

const packs = document.querySelector<HTMLDivElement>('#packs')!;
const importBox = document.querySelector<HTMLDivElement>('#import-box')!;
const dropzone = document.querySelector<HTMLElement>('#dropzone')!;
const panel = document.querySelector<HTMLDivElement>('#editor')!;
const back = document.querySelector<HTMLButtonElement>('#edit-back')!;
const behind = document.querySelectorAll<HTMLElement>('header, .library');


/* =========================
   Import Section
   ========================= */

/* The drop box is large until there are stickers, then it leaves the room to them. */
function resize() {
  /* The loading bar has its place, so the size waits until it has gone. */
  if (importBox.querySelector('sakuga-progress')) {
    return;
  }

  const compact = packs.childElementCount > 0;

  importBox.classList.toggle('compact', compact);
  dropzone.toggleAttribute('compact', compact);
  dropzone.setAttribute('label', compact ? 'Upload files' : 'Drop or choose files');
}

new MutationObserver(resize).observe(packs, { childList: true });
new MutationObserver(resize).observe(importBox, { childList: true });
resize();


/* =========================
   Editor Overlay
   ========================= */

const phone = matchMedia('(max-width: 40rem)');
let trigger: HTMLElement | null = null;
let wasCovered = false;

/* The page behind the full-screen editor cannot be reached, and gets the focus back afterwards. */
function follow() {
  const covered = !panel.hidden && phone.matches;

  behind.forEach((part) => (part.inert = covered));

  if (covered && !wasCovered) {
    trigger = document.activeElement as HTMLElement;
    back.focus({ preventScroll: true });
  } else if (!covered && wasCovered && trigger?.isConnected) {
    trigger.focus({ preventScroll: true });
  }

  wasCovered = covered;
}

new MutationObserver(follow).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
phone.addEventListener('change', follow);

/* Cancel is the second button from the end. */
const cancel = () => [...panel.querySelectorAll('button')].at(-2)!.click();

back.addEventListener('click', cancel);
document.addEventListener('keydown', (event) => event.key === 'Escape' && wasCovered && !document.querySelector('dialog[open]') && cancel());
