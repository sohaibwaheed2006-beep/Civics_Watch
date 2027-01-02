/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
    // Only the website's own files: watching the phone app, Python packages and
    // the local database costs memory and reloads the page for nothing.
    watch: { ignored: ['mobile*', 'app', '.venv', '.local', 'uploads', 'dist'].map((dir) => path.resolve(__dirname, dir) + '/**').map((p) => p.replaceAll('\\', '/')) },
    // Proxy /api/v1 to the FastAPI backend so the browser only ever talks to
    // the Vite origin.
    proxy: Object.fromEntries(
      ['/api/v1', '/health'].map((path) => [path, { target: 'http://127.0.0.1:8000', changeOrigin: true }])
    ),
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Whatever stands in .env, no test loads Cloudflare's box.
    env: { VITE_TURNSTILE_SITE_KEY: '' },
  },
});
