import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const frontendDir = path.join(__dirname, '../frontend');

export default defineConfig({
  plugins: [react()],
  root: frontendDir,
  base: './',
  build: {
    outDir: path.join(__dirname, 'dist/renderer'),
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      '@': path.join(frontendDir, 'src'),
    },
  },
  css: {
    postcss: frontendDir,
  },
  define: {
    // Inject electron detection
    'import.meta.env.VITE_IS_ELECTRON': JSON.stringify(true),
  },
});
