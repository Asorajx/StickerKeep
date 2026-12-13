import { spawn } from 'node:child_process';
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

export default defineConfig({
  plugins: [localServer()],
  server: {
    proxy: { '/api': { target: `http://127.0.0.1:${SERVER_PORT}`, changeOrigin: true } },
  },
  build: {
    rolldownOptions: {
      input: ['index.html', 'packs.html', 'drop.html'],
    },
  },
});
