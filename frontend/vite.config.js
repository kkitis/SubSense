import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The browser calls /api on this dev server. Vite forwards those requests to Express.
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
