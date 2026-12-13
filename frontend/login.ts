import './effects';

const button = document.querySelector<HTMLButtonElement>('#login')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
let signedIn = false;

/* The server says where logging in stands. Without log in settings it says nothing, and no button shows. */
async function check() {
  const response = await fetch('/api/me').catch(() => null);
  const me = response?.ok ? await response.json().catch(() => null) : null;

  if (me) {
    signedIn = me.signedIn;
    button.textContent = signedIn ? 'Log out' : 'Log in with Telegram';
    button.hidden = false;
  }
}

/* Telegram sends the browser back here, with a word when it did not work. */
function report() {
  const result = new URLSearchParams(location.search).get('login');

  if (result) {
    status.textContent = result === 'refused' ? 'This Telegram account cannot use StickerKeep.' : 'Log in failed. Try again.';
    status.classList.add('error');
    history.replaceState(null, '', location.pathname);
  }
}

button.addEventListener('click', async () => {
  if (!signedIn) {
    return location.assign('/api/login');
  }

  await fetch('/api/logout', { method: 'POST' }).catch(() => null);
  check();
});

/* The online version has no server to log in to. */
if (import.meta.env.MODE !== 'site') {
  report();
  check();
}
