/* For a file already known to be WebP. */
export function isAnimatedWebp(bytes: Uint8Array) {
  return String.fromCharCode(...bytes.subarray(12, 16)) === 'VP8X' && Boolean((bytes[20] ?? 0) & 2);
}

/* The file's first bytes show its real type, whatever its name says. */
export function detectType(bytes: Uint8Array) {
  const head = String.fromCharCode(...bytes.subarray(0, 12));

  if (head.startsWith('RIFF') && head.endsWith('WEBP')) {
    return 'image/webp';
  }

  if (head.startsWith('GIF8')) {
    return 'image/gif';
  }

  /* WebM shares these bytes with other Matroska files, which are refused when read. */
  if (head.startsWith('\x1a\x45\xdf\xa3')) {
    return 'video/webm';
  }

  if (head.startsWith('\x89PNG')) {
    return 'image/png';
  }

  return head.startsWith('\xff\xd8\xff') ? 'image/jpeg' : null;
}
