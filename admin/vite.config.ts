import { defineConfig } from 'vite';

// Admin SPA. Hash routing (#links / #people) so no Worker fallback is needed.
// `base: './'` keeps built asset URLs relative: the Worker can serve the
// built `admin/dist` under /admin/ without a rebuild.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    // Real API mode (VITE_API=real): proxy /api to `wrangler dev` (Nation).
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
});
