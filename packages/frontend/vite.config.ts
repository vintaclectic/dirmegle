import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Resolve libsodium's ESM entry for Rollup
// libsodium-wrappers ESM does `import e from "./libsodium.mjs"` which Rollup
// can't resolve because libsodium is a separate package. We provide the absolute path.
const libsodiumESM = path.resolve(
  __dirname,
  '../../node_modules/libsodium/dist/modules-esm/libsodium.mjs'
)

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 4502,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:4500',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:4501',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  preview: {
    port: 4502,
  },
  optimizeDeps: {
    include: ['libsodium-wrappers'],
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      plugins: [
        {
          name: 'resolve-libsodium',
          resolveId(source: string, importer: string | undefined) {
            if (source === './libsodium.mjs' && importer?.includes('libsodium-wrappers')) {
              return { id: libsodiumESM, external: false }
            }
            return null
          },
        },
      ],
    },
  },
})
