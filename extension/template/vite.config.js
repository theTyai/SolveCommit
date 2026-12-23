import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The path the site is served under. "/" for Vercel, a custom domain and local dev;
// the GitHub Pages workflow sets BASE_PATH=/<repo>/ because Pages serves it there.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1200 },
});
