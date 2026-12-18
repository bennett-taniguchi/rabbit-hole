import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // the data scripts write thousands of files here; watching them reloads the page constantly.
    // Vite only serves public files it knew at startup or saw through the watcher, so restart
    // the dev server after `npm run images` adds new pictures.
    watch: { ignored: ['**/.cache/**', '**/data/**', '**/public/img/**', '**/public/data/**'] },
  },
});
