import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Code changes show after a page refresh. Pushing them into open pages crashed pages that were in use.
    hmr: false,
    // Sends /api calls to the backend, so both work as one site
    proxy: { '/api': 'http://localhost:5000' },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
