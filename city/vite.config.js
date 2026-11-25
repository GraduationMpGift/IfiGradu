import { defineConfig } from 'vite';

// base './' so the built folder works from any address (GitHub Pages sub-folder, Netlify, a file server)
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 900 }
});
