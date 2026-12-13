import { picked } from './builder';
import './effects';
import { keepi } from './mascot/app';

/* The parts that change the pack. The status stays outside, so it is still read out. */
const locked = document.querySelectorAll<HTMLElement>('.columns > :not(.builder), #title, #picked');
const title = document.querySelector<HTMLElement & { value: string }>('#title')!;
const button = document.querySelector<HTMLElement & { disabled: boolean }>('#publish')!;
const status = document.querySelector<HTMLParagraphElement>('#publish-status')!;

const NOT_RUNNING = 'StickerKeep is not running on this computer.';

/* The same pack keeps the same link, so pressing Publish again never makes a second copy. */
let last = { pack: '', link: '' };

const base64 = (file: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });

/* Sends the pack and follows the reply, one line for each step. Returns the new pack's name. */
async function send(body: string) {
  const response = await fetch('/api/publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => null);

  if (!response?.ok) {
    throw new Error((await response?.json().catch(() => null))?.error ?? NOT_RUNNING);
  }

  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';

  for (let part = await reader.read().catch(() => null); part && !part.done; part = await reader.read().catch(() => null)) {
    const lines = (text + part.value).split('\n');

    text = lines.pop()!;

    for (const { link, done, total, name, error } of lines.map((line) => JSON.parse(line))) {
      /* Kept at once, so a stopped publish can carry on with it. */
      last.link = link ?? last.link;

      if (error) {
        throw new Error(error);
      }

      if (name) {
        return name as string;
      }

      status.textContent = `Publishing ${done} / ${total}…`;
    }
  }

  throw new Error('Publishing stopped. Press Publish again to carry on.');
}

function fail(message: string) {
  status.textContent = message;
  status.classList.add('error');
  keepi.react('confused');
}

async function publish() {
  const name = title.value.trim();

  status.classList.remove('error');

  if (!name) {
    return fail('Name your pack.');
  }

  if (picked.some((sticker) => !sticker.emoji.length)) {
    return fail('Give every sticker an emoji.');
  }

  const done = keepi.start();

  /* The pack cannot change while it is being sent. */
  locked.forEach((part) => (part.inert = true));
  button.disabled = true;
  status.textContent = 'Publishing…';

  try {
    const stickers = await Promise.all(picked.map(async ({ pack, id, emoji, file }) => (file ? { file: await base64(file), emoji } : { pack, id, emoji })));
    const pack = JSON.stringify([name, stickers]);

    if (pack !== last.pack) {
      last = { pack, link: '' };
    }

    const published = await send(JSON.stringify({ link: last.link, title: name, stickers }));
    const link = document.createElement('a');

    Object.assign(link, { href: `https://t.me/addstickers/${published}`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Open in Telegram' });
    status.textContent = 'Published. ';
    status.append(link);
    keepi.react('published');
  } catch (error) {
    fail(error instanceof Error ? error.message : 'Publishing failed.');
  } finally {
    locked.forEach((part) => (part.inert = false));
    button.disabled = false;
    done();
  }
}

button.addEventListener('click', publish);
