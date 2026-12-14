const dialog = document.querySelector<HTMLDialogElement>('#ask')!;
const [cancelButton, yesButton] = dialog.querySelectorAll('button');
const again = dialog.querySelector('label')!;
const tick = again.querySelector('input')!;

const askDelete = document.querySelector<HTMLInputElement>('#ask-delete')!;
const deleteSkips = ['skip-file-delete', 'skip-pack-delete'];

cancelButton.addEventListener('click', () => dialog.close());
yesButton.addEventListener('click', () => dialog.close('yes'));

/* Storage can be blocked, and then the question is simply asked every time. */
function skipped(key: string) {
  try {
    return localStorage.getItem(key) === 'yes';
  } catch {
    return false;
  }
}

/* The setting is off once either delete question is turned off. Turning it on brings both back. */
document.querySelector('#settings-menu')!.addEventListener('beforetoggle', () => (askDelete.checked = !deleteSkips.some(skipped)));

askDelete.addEventListener('change', () => {
  try {
    deleteSkips.forEach((key) => (askDelete.checked ? localStorage.removeItem(key) : localStorage.setItem(key, 'yes')));
  } catch {}
});

/* Resolves to true only when the named button is pressed. Cancel and Escape say no. */
/* A question with a skip name can be turned off, which then counts as yes. */
export async function ask(question: string, yes: string, skip?: string) {
  if (skip && skipped(skip)) {
    return true;
  }

  again.hidden = !skip;
  tick.checked = false;
  dialog.querySelector('p')!.textContent = question;
  yesButton.textContent = yes;
  dialog.returnValue = '';
  dialog.showModal();

  await new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));

  /* The tick only counts when the action goes ahead. */
  if (dialog.returnValue === 'yes' && skip && tick.checked) {
    try {
      localStorage.setItem(skip, 'yes');
    } catch {}
  }

  return dialog.returnValue === 'yes';
}
