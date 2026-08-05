/**
 * Environment loading — MUST be the first import in the process.
 *
 * WHY THIS FILE EXISTS AS ITS OWN MODULE:
 * Several modules (services/billing.ts, routes/ice.ts) capture their config
 * into `const`s at module top-level. ES module imports are hoisted and
 * evaluated *before* any statement in the importing file, so calling
 * dotenv.config() inside index.ts would run AFTER those modules had already
 * snapshotted an empty process.env. Putting the load in a module and importing
 * it first makes the ordering explicit and guaranteed: this module's body runs
 * before any module imported after it.
 *
 * THE PATH PROBLEM IT SOLVES:
 * The monorepo keeps ONE .env at the repo root, but pm2 starts the API with
 * cwd=packages/api. A bare dotenv.config() resolves './.env' against the cwd,
 * finds nothing, and returns silently — so every secret falls back to its
 * default. That is how STRIPE_SECRET_KEY read as empty (billing reported
 * "mode: off" with valid live keys sitting in the file) and, far worse, how
 * JWT_SECRET silently fell back to the hardcoded dev secret in production.
 * Resolving relative to this file instead of the cwd makes it cwd-independent.
 */

import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

// Compiled layout: <root>/packages/api/dist/env.js  -> up 3 = <root>
// Source layout:   <root>/packages/api/src/env.ts   -> up 3 = <root>
// Both land on the repo root, so this works compiled or via tsx.
const ROOT_ENV = resolve(here, '../../../.env');

const result = loadEnv({ path: ROOT_ENV });

/** True when the root .env was found and parsed. */
export const envLoaded = !result.error;

/** Absolute path we attempted to load, surfaced for diagnostics. */
export const envPath = ROOT_ENV;

if (result.error) {
  // Not fatal — a container/systemd deploy may inject real env vars directly.
  // But it must never be silent, because the failure mode is "everything works
  // until money and auth quietly use defaults".
  console.warn(
    `[env] no .env at ${ROOT_ENV} — relying on the ambient environment. ` +
      `If secrets look unset, this is why.`
  );
}

/**
 * Fail-closed check for secrets that must never fall back to a default in
 * production. Called from the server entrypoint after loading.
 */
export function assertProductionSecrets(): void {
  if ((process.env.NODE_ENV || 'development') !== 'production') return;

  const missing: string[] = [];
  if (!process.env.JWT_SECRET) missing.push('JWT_SECRET');

  if (missing.length > 0) {
    throw new Error(
      `Refusing to start in production without: ${missing.join(', ')}. ` +
        `A default JWT secret means anyone can mint a valid token for any user. ` +
        `Set them in ${ROOT_ENV}.`
    );
  }
}
