import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // In development the browser talks only to Vite (:5173), which forwards /api to Express (:3000).
    // The browser therefore sees a single origin, exactly as in production, where Express serves
    // both the API and the built app.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
