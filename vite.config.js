import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  root: path.resolve('client'),
  plugins: [react()],
  build: {
    outDir: path.resolve('dist'),
    emptyOutDir: true
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3845',
        changeOrigin: true
      },
      '/ws': {
        target: 'ws://127.0.0.1:3845',
        ws: true
      }
    }
  }
});
