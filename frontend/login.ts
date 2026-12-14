import './effects';

const button = document.querySelector<HTMLButtonElement>('#login')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const account = document.querySelector<HTMLButtonElement>('#account')!;
const menu = document.querySelector<HTMLDivElement>('#account-menu')!;
let signedIn = false;

/* The server says where logging in stands. Without log in settings it says nothing, and no button shows. */
async function check() {
  const response = await fetch('/api/me').catch(() => null);
  const me = response?.ok ? await response.json().catch(() => null) : null;

  if (me) {
    signedIn = me.signedIn;
    button.textContent = signedIn ? 'Log out' : 'Log in';

    if (!signedIn) {
      /* A phone has no room for the rest of the words. */
      const rest = document.createElement('span');

      rest.className = 'long';
      rest.textContent = ' with Telegram';
      button.append(rest);
    }
    button.hidden = false;

    /* A phone shows Log out in the account menu instead. */
    button.classList.toggle('signed-in', signedIn);
    account.hidden = !signedIn;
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

async function logOut() {
  menu.hidePopover();
  await fetch('/api/logout', { method: 'POST' }).catch(() => null);
  check();
}

button.addEventListener('click', () => (signedIn ? logOut() : location.assign('/api/login')));
document.querySelector('#logout')!.addEventListener('click', logOut);

/* The online version has no server to log in to. */
if (import.meta.env.MODE !== 'site') {
  report();
  check();
}
