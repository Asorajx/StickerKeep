import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the licence notices name what ships with the app', () => {
  const notices = read('assets/licenses/THIRD_PARTY_LICENSES.txt');
  const packages = Object.keys(JSON.parse(read('package.json')).dependencies);

  for (const name of packages) {
    expect(notices).toContain(`${name} ${JSON.parse(read(`node_modules/${name}/package.json`)).version}:`);
  }

  expect(notices).toContain('Copyright (c) 2026 Justin Finkelman');
});
