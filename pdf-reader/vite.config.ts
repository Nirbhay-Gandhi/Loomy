import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

// PDF.js loads CMaps, standard fonts, ICC profiles, and optional WASM helpers at
// runtime. Copying them into the app keeps the reader self-contained (no CDN).
const pdfjsTargets = ['cmaps', 'standard_fonts', 'wasm', 'iccs'].map((folder) => ({
  src: `node_modules/pdfjs-dist/${folder}/*`,
  dest: `pdfjs/${folder}`,
}));

export default defineConfig({
  plugins: [react(), viteStaticCopy({ targets: pdfjsTargets })],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
  },
});
