import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { SERVER_PORT } from './shared/pack.ts';

/* Runs the local server beside the development server, so one command starts both. */
function localServer(): Plugin {
  return {
    name: 'local-server',
    apply: (_, { command }) => command === 'serve' && !process.env.VITEST,
    configureServer(server) {
      const settings = `--env-file-if-exists=${join(homedir(), '.stickerkeep.env')}`;
      const child = spawn(process.execPath, ['--watch', '--watch-preserve-output', settings, 'backend/main.ts'], {
        cwd: server.config.root,
        stdio: 'inherit',
      });

      server.httpServer?.once('close', () => child.kill());
    },
  };
}

/* The licences ask that their notices go wherever the code goes, so the built site carries them. */
function licences(): Plugin {
  return {
    name: 'licences',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_LICENSES.txt', source: readFileSync('assets/licenses/THIRD_PARTY_LICENSES.txt') });
    },
  };
}

export default defineConfig({
  plugins: [localServer(), licences()],
  server: {
    proxy: { '/api': { target: `http://127.0.0.1:${SERVER_PORT}`, changeOrigin: true } },
  },
  build: {
    /* Small files stay as files, as the pages' security policy does not allow them inside the page. */
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: ['index.html', 'drop.html'],
    },
  },
});
