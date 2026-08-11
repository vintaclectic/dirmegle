/**
 * Growth routes — the public social-proof counter and the owner's dashboard.
 *
 *   - GET  /api/growth/pulse      (public)     live counter for the landing page
 *   - POST /api/growth/land       (public)     record where a visitor came from
 *   - GET  /api/growth/dashboard  (owner)      the full snapshot
 *   - GET  /api/growth/curve      (owner)      concurrency time series
 *   - POST /api/growth/sample     (owner)      force a concurrency sample
 *   - POST /api/growth/trickle    (owner)      force a trickle post candidate
 *
 * SECURITY POSTURE — the two halves of this file have opposite threat models:
 *
 * PUBLIC (`pulse`, `land`) is unauthenticated and therefore assumed hostile. It
 * returns only aggregate counts that reveal nothing about any individual, is
 * rate-limited, and is cached so it cannot be used as a DB amplification lever
 * during a traffic spike — which is precisely when a viral post would point a
 * crowd at it.
 *
 * OWNER (everything else) exposes the business's vital signs: growth rate,
 * channel performance, retention. That is competitively sensitive and gated on
 * `x-owner-token` — the same mechanism the referral qualify-sweep uses, kept
 * identical on purpose so there is exactly one owner-auth pattern in this API
 * to audit. It is checked with a length-safe comparison and refuses outright if
 * the env var is unset, so a misconfigured deploy fails closed rather than
 * serving the dashboard to the internet.
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import {
  publicPulse,
  snapshot,
  concurrencyCurve,
  sampleConcurrency,
  recordAcquisition,
  pruneSamples,
} from '../services/growth.js';
import { emitTrickleCandidate } from '../services/broadcast.js';
import { ACQUISITION_CHANNELS } from '@dirmegle/shared';

/**
 * Owner gate. Fails closed when OWNER_API_TOKEN is unset.
 *
 * timingSafeEqual over a plain `!==` because this token guards the whole
 * business-metrics surface and is long-lived; a timing oracle on a long-lived
 * secret is a real, if slow, attack. The length pre-check is required because
 * timingSafeEqual throws on mismatched buffer lengths.
 */
function requireOwner(request: FastifyRequest, reply: FastifyReply): boolean {
  const expected = process.env.OWNER_API_TOKEN;
  const provided = request.headers['x-owner-token'];

  if (!expected || typeof provided !== 'string' || provided.length !== expected.length) {
    reply.code(401).send({ error: 'unauthorized' });
    return false;
  }
  if (!timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) {
    reply.code(401).send({ error: 'unauthorized' });
    return false;
  }
  return true;
}

const landSchema = z.object({
  /** Normalized client-side hint; server re-normalizes regardless. */
  channel: z.enum(ACQUISITION_CHANNELS).optional(),
  campaign: z.string().max(80).optional(),
  referrer: z.string().max(300).optional(),
  landingPath: z.string().max(200).optional(),
  /** Anonymous visitor id, so a landing can be tied to a later signup. */
  visitorId: z.string().min(8).max(64),
});

/**
 * In-process cache for the public pulse.
 *
 * 10 seconds is short enough that the counter still feels live (the number
 * genuinely moves while you watch it) and long enough that a front-page spike
 * collapses thousands of requests into one query. Deliberately in-process
 * rather than Redis: this is a 4-integer payload and a cache miss costs one
 * indexed count — reaching for shared infrastructure would add a dependency and
 * a failure mode to save nothing.
 */
let pulseCache: { at: number; data: unknown } | null = null;
const PULSE_TTL_MS = 10_000;

/**
 * Pending landing attributions, held until the visitor registers.
 *
 * A visitor lands (no account yet), then may sign up minutes later. The channel
 * must survive that gap. Kept in memory with a hard cap rather than a table
 * because it is short-lived, worthless if lost (we degrade to 'direct'), and a
 * DB write per anonymous pageview is a cost we refuse to pay at scale.
 */
const landingMemo = new Map<string, { channel?: string; campaign?: string; referrer?: string; landingPath?: string; at: number }>();
const LANDING_MEMO_MAX = 20_000;
const LANDING_MEMO_TTL_MS = 6 * 60 * 60 * 1000; // 6h

function memoSet(visitorId: string, v: Omit<NonNullable<ReturnType<typeof landingMemo.get>>, 'at'>): void {
  // Evict expired first, then oldest, so a flood can never grow this unbounded.
  const now = Date.now();
  if (landingMemo.size >= LANDING_MEMO_MAX) {
    for (const [k, val] of landingMemo) {
      if (now - val.at > LANDING_MEMO_TTL_MS) landingMemo.delete(k);
    }
    if (landingMemo.size >= LANDING_MEMO_MAX) {
      const oldest = landingMemo.keys().next().value;
      if (oldest) landingMemo.delete(oldest);
    }
  }
  landingMemo.set(visitorId, { ...v, at: now });
}

/**
 * Consume a stored landing. Exported so the registration path can attribute a
 * new account without this route needing to know about auth.
 */
export function consumeLanding(visitorId: string | undefined | null) {
  if (!visitorId) return null;
  const v = landingMemo.get(visitorId);
  if (!v) return null;
  landingMemo.delete(visitorId);
  if (Date.now() - v.at > LANDING_MEMO_TTL_MS) return null;
  return v;
}

export async function growthRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /api/growth/pulse
   * The honest live counter. Powers the landing page's social proof.
   */
  fastify.get(
    '/api/growth/pulse',
    { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } },
    async (_request, reply) => {
      const now = Date.now();
      if (pulseCache && now - pulseCache.at < PULSE_TTL_MS) {
        // Tell intermediaries they may serve this too — a CDN edge absorbing
        // the counter is pure upside during a spike.
        reply.header('cache-control', 'public, max-age=10');
        return reply.send(pulseCache.data);
      }
      const data = publicPulse();
      pulseCache = { at: now, data };
      reply.header('cache-control', 'public, max-age=10');
      return reply.send(data);
    }
  );

  /**
   * POST /api/growth/land
   * A visitor arrived. Anonymous — records the channel for later attribution.
   *
   * Returns 204: there is nothing useful to say back, and an empty body means
   * a bot gets zero signal about whether its value was accepted.
   */
  fastify.post(
    '/api/growth/land',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = landSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(204).send();

      const { visitorId, channel, campaign, referrer, landingPath } = parsed.data;
      memoSet(visitorId, {
        channel,
        campaign,
        // Prefer the real Referer header over the client's claim when present:
        // the header is set by the browser and cannot be spoofed by page JS,
        // making it the more trustworthy of the two.
        referrer: (request.headers.referer as string | undefined) ?? referrer,
        landingPath,
      });
      return reply.code(204).send();
    }
  );

  /**
   * GET /api/growth/dashboard
   * Everything Vinta needs to steer acquisition, in one request.
   */
  fastify.get('/api/growth/dashboard', async (request, reply) => {
    if (!requireOwner(request, reply)) return;
    return reply.send(snapshot());
  });

  /**
   * GET /api/growth/curve?hours=24
   * Concurrency time series for the dashboard chart.
   */
  fastify.get('/api/growth/curve', async (request, reply) => {
    if (!requireOwner(request, reply)) return;
    const raw = Number((request.query as { hours?: string })?.hours ?? 24);
    // Clamped: an unbounded range would let one request scan the whole table.
    const hours = Number.isFinite(raw) ? Math.min(Math.max(Math.trunc(raw), 1), 24 * 90) : 24;
    return reply.send({ hours, points: concurrencyCurve(hours) });
  });

  /**
   * POST /api/growth/sample
   * Force a concurrency sample. The worker calls this on a timer; exposed so a
   * human can take a reading during a launch.
   */
  fastify.post('/api/growth/sample', async (request, reply) => {
    if (!requireOwner(request, reply)) return;
    return reply.send(sampleConcurrency());
  });

  /**
   * POST /api/growth/prune
   * Roll up old raw samples. Called nightly by the worker.
   */
  fastify.post('/api/growth/prune', async (request, reply) => {
    if (!requireOwner(request, reply)) return;
    return reply.send({ remaining: pruneSamples() });
  });

  /**
   * POST /api/growth/trickle
   * Generate one social post candidate from current live facts.
   * Always approve-first — this can never post publicly by itself.
   */
  fastify.post('/api/growth/trickle', async (request, reply) => {
    if (!requireOwner(request, reply)) return;
    return reply.send(await emitTrickleCandidate());
  });
}

/** Re-exported so the auth route can attribute a signup in one import. */
export { recordAcquisition };

export default growthRoutes;
