import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

// Run from v2 with: npx vite --config preview/vite.config.ts
// Build the same app in one JS chunk for the standalone offline preview.
export default defineConfig({
  base: './',
  plugins: [preact()],
  build: {
    outDir: '../ops/tmp/boarding-preview',
    target: 'es2022',
  },
});
