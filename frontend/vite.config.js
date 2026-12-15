import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development /api, /u and /t are proxied to the backend so no CORS setup is needed.
export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom', 'react-router-dom'], charts: ['recharts'] } } } },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:5000', '/health': 'http://localhost:5000' },
  },
});
