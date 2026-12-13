/* The file's first bytes show its real type, whatever its name says. */
export function detectType(bytes: Uint8Array) {
  const head = String.fromCharCode(...bytes.subarray(0, 12));

  if (head.startsWith('RIFF') && head.endsWith('WEBP')) {
    return 'image/webp';
  }

  if (head.startsWith('GIF8')) {
    return 'image/gif';
  }

  if (head.startsWith('\x89PNG')) {
    return 'image/png';
  }

  return head.startsWith('\xff\xd8\xff') ? 'image/jpeg' : null;
}
