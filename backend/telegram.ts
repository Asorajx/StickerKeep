export interface Sticker {
  file_id: string;
  file_unique_id: string;
  type: string;
  width: number;
  height: number;
  is_animated: boolean;
  is_video: boolean;
  emoji?: string;
  file_size?: number;
  thumbnail?: { file_id: string };
}

export const stickerFormat = (sticker: Sticker) => (sticker.is_video ? 'video' : sticker.is_animated ? 'animated' : 'static');

export interface StickerSet {
  name: string;
  title: string;
  stickers: Sticker[];
}

export interface Upload {
  field: string;
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export class TelegramError extends Error {}

/* Errors carry only the method and Telegram's reply, never the address, which holds the token. */
export function createApi(token: string, send: typeof fetch = fetch) {
  return async function call<T>(method: string, params: Record<string, unknown> = {}, files: Upload[] = []): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const form = new FormData();

      for (const [key, value] of Object.entries(params)) {
        form.append(key, typeof value === 'string' ? value : JSON.stringify(value));
      }

      for (const file of files) {
        form.append(file.field, new Blob([file.bytes]), file.name);
      }

      let reply;

      try {
        const response = await send(`https://api.telegram.org/bot${token}/${method}`, {
          method: 'POST',
          /* Telegram rejects an empty form, so send no body when there is nothing in it. */
          body: Object.keys(params).length ? form : undefined,
          signal: AbortSignal.timeout(30_000),
        });
        reply = await response.json();
      } catch (error) {
        /* Only the short error code is shown, as the full message could include the address. */
        const { name, cause } = error as { name: string; cause?: { code?: string } };

        throw new Error(`${method}: no reply (${cause?.code ?? name}). It may or may not have happened, so run the command again to check.`);
      }

      if (reply.ok) {
        return reply.result as T;
      }

      const wait = reply.parameters?.retry_after;

      /* A "too many requests" reply means nothing happened, so it is safe to send again. */
      if (wait && attempt < 4) {
        console.log(`Telegram asked to wait ${wait} seconds.`);
        await new Promise((resolve) => setTimeout(resolve, wait * 1000));
        continue;
      }

      throw new TelegramError(`${method}: ${reply.description}`);
    }
  };
}

/* Fetches a file that getFile pointed to, and gives up past the size limit. */
export function createDownload(token: string, send: typeof fetch = fetch) {
  return async function download(path: string, limit: number) {
    const chunks: Uint8Array[] = [];
    let size = 0;

    try {
      const response = await send(`https://api.telegram.org/file/bot${token}/${path}`, { redirect: 'error', signal: AbortSignal.timeout(30_000) });

      if (!response.ok || !response.body) {
        throw new Error();
      }

      for await (const chunk of response.body) {
        size += chunk.length;

        if (size > limit) {
          throw new Error();
        }

        chunks.push(chunk);
      }
    } catch {
      /* The original error is dropped, as it could include the address. */
      throw new Error('download: the file could not be fetched.');
    }

    return Buffer.concat(chunks);
  };
}
