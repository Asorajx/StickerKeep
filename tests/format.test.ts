import { expect, test } from 'vitest';
import { detectType } from '../shared/format';

const bytes = (text: string) => Uint8Array.from(text, (character) => character.charCodeAt(0));

test('reads the type from the first bytes', () => {
  expect(detectType(bytes('RIFF\0\0\0\0WEBP'))).toBe('image/webp');
  expect(detectType(bytes('GIF89a'))).toBe('image/gif');
  expect(detectType(bytes('\x1a\x45\xdf\xa3'))).toBe('video/webm');
  expect(detectType(bytes('\x89PNG\r\n'))).toBe('image/png');
  expect(detectType(bytes('\xff\xd8\xff\xe0'))).toBe('image/jpeg');
  expect(detectType(bytes('<html>'))).toBeNull();
});
