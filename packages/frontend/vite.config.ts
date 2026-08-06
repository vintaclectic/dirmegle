import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The Cloudflare tunnel forwards the ORIGINAL Host header, so vite sees the
// public hostname rather than localhost. Vite's host check answers "Blocked
// request" to anything it wasn't told about — which renders the live site a
// plain-text error page while every service underneath reports perfectly
// healthy. That failure is invisible to server-side health checks, so this
// list is load-bearing: every public hostname the tunnel serves MUST appear
// here, or that hostname is dead on arrival.
//
// Declared once and shared by both `server` and `preview`. They were previously
// two hand-maintained copies, which is a silent trap: adding a hostname to one
// leaves the other returning 403 for that host alone.
//
// `dirmegle.vintaclectic.com` is the live public home today. The apex is not
// served yet because TWO Cloudflare zones exist for dirmegle.com: the one we
// hold a credential for is delegated brenda/merlin, while public resolvers read
// anuj/may (proven 2026-08-06 — a TXT probe resolves on brenda and NXDOMAINs on
// anuj/may). That is a DNS-ownership problem, not a code one. Both hostnames are
// listed here so the cutover needs no code change and no redeploy.
const ALLOWED_HOSTS = [
  'dirmegle.com',
  'www.dirmegle.com',
  'dirmegle.vintaclectic.com',
  'localhost',
  '127.0.0.1',
]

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
    allowedHosts: ALLOWED_HOSTS,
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
    allowedHosts: ALLOWED_HOSTS,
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
