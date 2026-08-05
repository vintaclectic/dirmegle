/**
 * ICE configuration — server-issued TURN credentials.
 *
 * WHY THIS ENDPOINT EXISTS: TURN credentials must never be baked into
 * frontend code. Anything shipped to the browser is public, and a permanent
 * TURN username/password in a JS bundle is an open relay for the whole
 * internet to run their traffic through on our bandwidth bill.
 *
 * Instead the client asks for ICE servers at match time and gets credentials
 * that expire in hours. Two supported shapes:
 *
 *   1. STATIC  — TURN_USERNAME / TURN_CREDENTIAL, handed out as-is. Simple,
 *      works with any provider, but the credential is long-lived.
 *   2. EPHEMERAL (preferred) — TURN_SECRET set, and we mint an HMAC
 *      credential per coturn's `use-auth-secret` REST scheme:
 *          username  = "<unix-expiry>:<userId>"
 *          credential = base64(HMAC-SHA1(secret, username))
 *      coturn validates this with no shared user database, and the credential
 *      dies on its own. This is what a real deployment should use.
 *
 * If no TURN is configured we still return STUN, and we say so honestly in
 * the payload so the client/ops can see that relay-only mode won't work.
 */

import type { FastifyInstance } from 'fastify';
import { createHmac } from 'node:crypto';
import { verifyJWT, type JWTPayload } from '../middleware/auth.js';

/** Public STUN — enough for the majority of users behind normal NAT. */
const STUN_URLS = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
  'stun:stun2.l.google.com:19302',
];

/** How long a minted TURN credential stays valid. */
const TURN_TTL_SECONDS = Number(process.env.TURN_TTL_SECONDS || 12 * 60 * 60);

interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

/** Split a comma-separated TURN_SERVER value into individual URLs. */
function turnUrls(): string[] {
  const raw = process.env.TURN_SERVER || '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (/^(turn|turns):/.test(s) ? s : `turn:${s}`));
}

/**
 * Mint a time-limited coturn REST credential.
 * Exported for tests — the expiry math is the part worth asserting on.
 */
export function mintTurnCredential(
  secret: string,
  userId: string,
  ttlSeconds: number = TURN_TTL_SECONDS,
  now: number = Date.now()
): { username: string; credential: string; expiresAt: number } {
  const expiry = Math.floor(now / 1000) + ttlSeconds;
  const username = `${expiry}:${userId}`;
  const credential = createHmac('sha1', secret).update(username).digest('base64');
  return { username, credential, expiresAt: expiry };
}

export interface IceConfigResult {
  iceServers: IceServer[];
  /** False when only STUN is available — relay-only mode cannot work. */
  turnAvailable: boolean;
  /** Seconds until the credentials expire; null for static/none. */
  ttl: number | null;
}

/** Build the ICE server list for a given user. */
export function buildIceConfig(userId: string): IceConfigResult {
  const servers: IceServer[] = [{ urls: STUN_URLS }];
  const urls = turnUrls();

  if (urls.length === 0) {
    return { iceServers: servers, turnAvailable: false, ttl: null };
  }

  const secret = process.env.TURN_SECRET;
  if (secret) {
    const { username, credential } = mintTurnCredential(secret, userId);
    servers.push({ urls, username, credential });
    return { iceServers: servers, turnAvailable: true, ttl: TURN_TTL_SECONDS };
  }

  const username = process.env.TURN_USERNAME;
  const credential = process.env.TURN_CREDENTIAL;
  if (username && credential) {
    servers.push({ urls, username, credential });
    return { iceServers: servers, turnAvailable: true, ttl: null };
  }

  // TURN URL set but no auth — usable only if the server allows anonymous
  // relay, which is rare. Advertise it, but don't claim TURN is available.
  servers.push({ urls });
  return { iceServers: servers, turnAvailable: false, ttl: null };
}

export async function iceRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /api/ice
   * Auth-required: credentials are per-user and rate-limited by the global
   * limiter, so an anonymous scraper can't farm relay credentials.
   */
  fastify.get('/api/ice', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const config = buildIceConfig(payload.userId);

    // Never cache: credentials are user-scoped and expiring.
    reply.header('Cache-Control', 'no-store');
    return reply.send(config);
  });
}

export default iceRoutes;
