/**
 * Loads the repo-root .env. Must be the first import: other modules read
 * process.env at load time. Signaling used to load nothing, so it never had
 * JWT_SECRET or INTERNAL_API_TOKEN and quietly ran without either.
 * Existing variables (pm2's env block) win over the file.
 */
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
} catch {
  console.warn('[env] no root .env found, using the ambient environment');
}

if (process.env.NODE_ENV === 'production') {
  for (const name of ['JWT_SECRET', 'INTERNAL_API_TOKEN']) {
    if (!process.env[name]) throw new Error(`Refusing to start in production without ${name}`);
  }
}
