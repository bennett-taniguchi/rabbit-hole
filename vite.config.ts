import { createReadStream, existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import type { Connect } from 'vite';
import { defineConfig, loadEnv } from 'vite';

const TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

/**
 * Pictures live in media/img, outside public/, so builds don't copy 1.3 GB (production serves
 * them from R2). In dev and preview they're served from disk at /img/, read on each request,
 * so newly downloaded ones show up without a restart.
 */
function serveMedia(): Connect.NextHandleFunction {
  const root = join(process.cwd(), 'media', 'img');
  return (req, res, next) => {
    const path = normalize(decodeURIComponent((req.url ?? '').split('?')[0]));
    const file = join(root, path);
    if (!file.startsWith(root) || !existsSync(file)) return next();
    res.setHeader('Content-Type', TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream');
    createReadStream(file).pipe(res);
  };
}

export default defineConfig(({ command, mode }) => {
  // a production build without a picture address would ship broken pictures
  if (command === 'build' && !loadEnv(mode, process.cwd(), 'VITE_').VITE_IMG_BASE) {
    console.warn('\n  ! VITE_IMG_BASE is not set: pictures will only work where /img/ is served (see .env.example)\n');
  }
  return {
    plugins: [
      {
        name: 'serve-media',
        configureServer: (server) => void server.middlewares.use('/img', serveMedia()),
        configurePreviewServer: (server) => void server.middlewares.use('/img', serveMedia()),
      },
    ],
    server: {
      // the data scripts write thousands of files here; watching them reloads the page constantly.
      // public/data stays watched so rebuilt game data is served without a restart.
      watch: { ignored: ['**/.cache/**', '**/media/**', '**/data/raw/**'] },
    },
  };
});
