import type { PackInfo } from '../shared/pack';
import { NOT_RUNNING, picked } from './builder';
import { keepi } from './mascot/app';
import { showProgress } from './progress';
import { gone, keep, published } from './saved';

/* The parts that change the pack. The status stays outside, so it is still read out. */
const locked = document.querySelectorAll<HTMLElement>('.sources, .editing, #editing-note, #show-saved, #title, #picked, #save-pack');
const title = document.querySelector<HTMLElement & { value: string }>('#title')!;
const button = document.querySelector<HTMLButtonElement>('#publish')!;
const status = document.querySelector<HTMLParagraphElement>('#publish-status')!;

/* A stopped publish keeps its link, so pressing Publish again never makes a second copy. */
let last = { pack: '', link: '' };

const base64 = (file: Blob) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });

/* What is in the published pack now. A pack that has gone can only be published again. */
async function remoteIds(name: string) {
  const response = await fetch(`/api/packs/${name}`).catch(() => null);
  const data = await response?.json().catch(() => null);

  if (response?.status === 404) {
    gone(name);
    throw new Error('This pack is no longer on Telegram.');
  }

  if (!response?.ok || !data) {
    throw new Error(data?.error ?? NOT_RUNNING);
  }

  return new Set<string>((data as PackInfo).stickers.map((sticker) => sticker.id));
}

/* Sends the pack and follows the reply, one line for each step. Returns the pack's name and sticker ids. */
async function send(path: string, body: string, doing: string, stopped: string, bar: ReturnType<typeof showProgress>) {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => null);

  if (!response?.ok) {
    throw new Error((await response?.json().catch(() => null))?.error ?? NOT_RUNNING);
  }

  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';

  for (let part = await reader.read().catch(() => null); part && !part.done; part = await reader.read().catch(() => null)) {
    const lines = (text + part.value).split('\n');

    text = lines.pop()!;

    for (const { link, done, total, name, ids, error } of lines.map((line) => JSON.parse(line))) {
      /* Kept at once, so a stopped publish can carry on with it. */
      last.link = link ?? last.link;

      if (error) {
        throw new Error(error);
      }

      if (name) {
        return { name: name as string, ids: ids as string[] };
      }

      status.textContent = `${doing} ${done} / ${total}…`;
      bar.set(done, total);
    }
  }

  throw new Error(stopped);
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
  const updating = published;
  const doing = updating ? 'Updating' : 'Publishing';

  status.textContent = `${doing}…`;
  const bar = showProgress(doing, button);

  try {
    const there = updating ? await remoteIds(updating) : new Set<string>();
    /* A sticker already in the published pack stays there, so it is not sent again. */
    const stickers = await Promise.all(
      picked.map(async ({ pack, id, emoji, file, remote }) => {
        if (remote && there.has(remote)) {
          return { pack: updating, id: remote, emoji };
        }

        return file ? { file: await base64(file), emoji } : { pack, id, emoji };
      }),
    );
    let body: object = { name: updating, title: name, stickers };

    if (!updating) {
      const pack = JSON.stringify([name, stickers]);

      if (pack !== last.pack) {
        last = { pack, link: '' };
      }

      body = { link: last.link, title: name, stickers };
    }

    const sent = await send(updating ? '/api/update' : '/api/publish', JSON.stringify(body), doing, `${doing} stopped. Press ${updating ? 'Update pack' : 'Publish'} again to carry on.`, bar);
    bar.finish();

    last = { pack: '', link: '' };
    await keep(sent.name, sent.ids);

    const link = document.createElement('a');

    Object.assign(link, { href: `https://t.me/addstickers/${sent.name}`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Open in Telegram' });
    status.textContent = updating ? 'Updated. ' : 'Published. ';
    status.append(link);
    keepi.react('published');
  } catch (error) {
    bar.stop();
    fail(error instanceof Error ? error.message : `${doing} failed.`);
  } finally {
    locked.forEach((part) => (part.inert = false));
    button.disabled = false;
    done();
  }
}

button.addEventListener('click', publish);
