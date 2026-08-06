/**
 * The single source of truth for where the API lives, and the only safe way to
 * read a JSON body off a Response.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * Every route on the API is mounted under `/api` (see packages/api/src/index.ts:
 * `fastify.get('/api/auth/google', ...)` etc). The production build ships
 * `VITE_API_URL=` (empty) because the app is served single-origin behind the
 * tunnel — the browser should just hit the same host it loaded from.
 *
 * The trap: `import.meta.env.VITE_API_URL || ''` evaluates to `''`, so
 * `` `${apiUrl}/auth/login` `` becomes `/auth/login` — which is NOT a route.
 * Fastify answers 404 with a ZERO-BYTE body and no content-type, and the very
 * next line, `await response.json()`, throws:
 *
 *     Failed to execute 'json' on 'Response': Unexpected end of JSON input
 *
 * That is the error every user hit on sign-up and log-in. It is not a network
 * fault and not a credentials fault — the request went to a path that does not
 * exist, and the empty 404 body poisoned the parse.
 *
 * So: never build a URL from the raw env var. Use `apiUrl()`. Never call
 * `response.json()` bare. Use `readJson()`.
 */

/**
 * Resolve the API origin+prefix.
 *
 * Empty / unset  -> '/api'  (single-origin deploy: same host, correct prefix)
 * '/api'         -> '/api'  (already right; do not double it)
 * 'https://x.io' -> 'https://x.io/api'
 *
 * Trailing slashes are trimmed so callers can always pass a leading-slash path.
 */
export function apiBase(): string {
  const raw = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '')

  // Single-origin deploy: same host as the page, under the /api prefix.
  if (raw === '') return '/api'

  // Already carries the prefix — using it verbatim avoids '/api/api/...'.
  if (raw === '/api' || raw.endsWith('/api')) return raw

  return `${raw}/api`
}

/**
 * Build a full API URL from a route path.
 * `apiUrl('/auth/login')` -> '/api/auth/login'
 */
export function apiUrl(path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`
  return `${apiBase()}${suffix}`
}

/**
 * Read a JSON body without ever throwing a raw SyntaxError at the user.
 *
 * A body can legitimately be empty (204, some 404s, a proxy timeout, an origin
 * that died mid-flight). In those cases we return a structured, *typed* error
 * envelope shaped exactly like the API's own error responses, so callers can
 * keep using `data.error?.message` and surface something a human understands
 * instead of "Unexpected end of JSON input".
 */
export async function readJson<T = any>(response: Response): Promise<T> {
  const text = await response.text()

  if (text.trim() === '') {
    return {
      success: false,
      error: {
        code: response.ok ? 'EMPTY_RESPONSE' : `HTTP_${response.status}`,
        message: response.ok
          ? 'The server returned an empty response.'
          : `The server returned ${response.status} ${response.statusText || ''}`.trim(),
      },
    } as T
  }

  try {
    return JSON.parse(text) as T
  } catch {
    // Non-JSON body — an HTML error page from a proxy is the usual culprit.
    return {
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: `The server returned an unexpected response (${response.status}).`,
      },
    } as T
  }
}
