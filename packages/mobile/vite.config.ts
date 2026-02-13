import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirnameMobile = path.dirname(fileURLToPath(import.meta.url));

// Resolve libsodium's ESM entry for Rollup (same fix as frontend)
const libsodiumESM = path.resolve(
  __dirnameMobile,
  '../../node_modules/libsodium/dist/modules-esm/libsodium.mjs'
);

export default defineConfig({
  plugins: [react()],
  root: '.',
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'esnext',
    rollupOptions: {
      input: {
        main: path.resolve(__dirnameMobile, 'index.html'),
      },
      plugins: [
        {
          name: 'resolve-libsodium',
          resolveId(source: string, importer: string | undefined) {
            if (source === './libsodium.mjs' && importer?.includes('libsodium-wrappers')) {
              return { id: libsodiumESM, external: false };
            }
            return null;
          },
        },
      ],
    },
  },
  resolve: {
    alias: {
      // Point @ to frontend src so frontend imports work
      '@': path.resolve(__dirnameMobile, '../frontend/src'),
      // Mobile-specific imports
      '@mobile': path.resolve(__dirnameMobile, 'src'),
    },
  },
  optimizeDeps: {
    include: ['libsodium-wrappers'],
  },
  define: {
    'import.meta.env.VITE_IS_MOBILE': JSON.stringify(true),
  },
  server: {
    host: true, // Allow access from mobile device on same network
    port: 5174,
  },
});
