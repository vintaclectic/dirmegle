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

// Vite plugin to resolve libsodium in both dev (esbuild) and build (rollup) modes
function resolveSodium() {
  return {
    name: 'resolve-libsodium',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined) {
      if (source === './libsodium.mjs' && importer?.includes('libsodium-wrappers')) {
        return { id: libsodiumESM, external: false }
      }
      return null
    },
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), resolveSodium()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 4502,
    strictPort: true,
    allowedHosts: ['dirmegle.com', 'www.dirmegle.com', 'localhost', '127.0.0.1'],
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
    host: '0.0.0.0',
    strictPort: true,
    // The Cloudflare tunnel forwards the original Host header, so preview sees
    // `dirmegle.com` rather than localhost. Vite's default host check answers
    // "Blocked request" to anything it wasn't told about — which would make the
    // live site a blank error page while every service underneath was healthy.
    allowedHosts: ['dirmegle.com', 'www.dirmegle.com', 'localhost', '127.0.0.1'],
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
  optimizeDeps: {
    include: ['libsodium-wrappers'],
    esbuildOptions: {
      target: 'esnext',
      plugins: [
        {
          name: 'resolve-libsodium-esbuild',
          setup(build) {
            build.onResolve({ filter: /^\.\/libsodium\.mjs$/ }, (args) => {
              if (args.importer.includes('libsodium-wrappers')) {
                return { path: libsodiumESM }
              }
              return null
            })
          },
        },
      ],
    },
  },
  esbuild: {
    target: 'esnext',
  },
  build: {
    target: 'esnext',
  },
})
