import { readdirSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join } from 'node:path';

const TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
};

export interface Site {
  /* The web address's host, which every request must name. */
  host: string;
  files: Map<string, { type: string; body: Uint8Array }>;
}

/* The built website is read once, so nothing a visitor asks for is looked up on disk. */
export function readSite(folder: string): Site['files'] {
  const files: Site['files'] = new Map();

  for (const name of readdirSync(folder, { recursive: true }) as string[]) {
    const path = join(folder, name);
    const type = TYPES[extname(name)];

    if (type && statSync(path).isFile()) {
      files.set(`/${name.replaceAll('\\', '/')}`, { type, body: readFileSync(path) });
    }
  }

  const page = files.get('/index.html');

  if (!page) {
    throw new Error('The website is not built. Run npm run build first.');
  }

  return files.set('/', page);
}

export function serveFile(files: Site['files'], request: IncomingMessage, response: ServerResponse) {
  const path = request.url?.split('?')[0] ?? '';
  const file = (request.method === 'GET' || request.method === 'HEAD') && files.get(path);

  if (!file) {
    response.writeHead(404, { 'Content-Type': 'text/plain' });
    return response.end('Not found.');
  }

  response.writeHead(200, {
    /* Built files have their contents in their names, so only they can be kept by the browser. */
    'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Content-Type': file.type,
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  });
  response.end(file.body);
}
