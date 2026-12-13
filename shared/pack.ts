/* The local server listens here, and the development server passes /api requests on to it. */
export const SERVER_PORT = 8787;

export interface PackInfo {
  name: string;
  title: string;
  stickers: { id: string; format: 'static' | 'animated' | 'video'; emoji: string; preview: 'image' | 'video' | null }[];
}

/* Takes only the pack name out of a link. The link itself is never opened. */
export function parsePackName(text: string) {
  const match = /^(?:(?:https:\/\/)?t\.me\/addstickers\/)?([A-Za-z][A-Za-z0-9_]{0,63})\/?$/.exec(text.trim());

  return match?.[1] ?? null;
}
