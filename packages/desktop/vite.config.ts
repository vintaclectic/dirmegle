import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const frontendDir = path.join(__dirname, '../frontend');

// Resolve libsodium's ESM entry for Rollup.
// libsodium-wrappers' ESM build does `import e from "./libsodium.mjs"`, which
// Rollup cannot resolve because libsodium is a SEPARATE package — the relative
// path points at a file that isn't there. This config builds the same frontend
// source as packages/frontend, so it needs the same alias; without it the
// desktop renderer build fails outright while the web build succeeds.
const libsodiumESM = path.resolve(
  __dirname,
  '../../node_modules/libsodium/dist/modules-esm/libsodium.mjs'
);

// Mirrors packages/frontend/vite.config.ts. A plain `resolve.alias` is not
// enough here: the bad specifier is the bare relative string "./libsodium.mjs",
// so it must be intercepted at resolve time and only when the importer is
// libsodium-wrappers — otherwise any other "./libsodium.mjs" would be captured.
function resolveSodium() {
  return {
    name: 'resolve-libsodium',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined) {
      if (source === './libsodium.mjs' && importer?.includes('libsodium-wrappers')) {
        return { id: libsodiumESM, external: false };
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [resolveSodium(), react()],
  root: frontendDir,
  base: './',
  // Same targets as packages/frontend. The renderer runs in Electron's bundled
  // Chromium, which supports top-level await; vite's default browser target does
  // not, and libsodium-wrappers uses TLA, so the default target fails the build.
  esbuild: {
    target: 'esnext',
  },
  build: {
    outDir: path.join(__dirname, 'dist/renderer'),
    emptyOutDir: true,
    target: 'esnext',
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
