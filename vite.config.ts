import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: './', // relative paths: required for Electron (file://) and Capacitor (https://localhost)
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || pkg.version) },
  build: { outDir: 'dist', chunkSizeWarningLimit: 2000, target: 'es2022' },
  server: { port: 5173 },
});
