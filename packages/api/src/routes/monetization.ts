/**
 * Monetization & retention routes.
 *
 * Covers three surfaces:
 *   - /api/plans, /api/me/entitlements — what's for sale, what you have
 *   - /api/streak — the show-up loop
 *   - /api/connections, /api/likes — the reconnect loop (the deep hook)
 *
 * Every paid capability is enforced here via the entitlements service. The
 * frontend hides locked controls for polish, but hiding is never the gate —
 * a forged request lands on these handlers and is refused with a 402 that
 * names the exact plan required, so the client can render the right upsell
 * without hardcoding pricing logic.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { verifyJWT, type JWTPayload } from '../middleware/auth.js';
import {
  can,
  getPlan,
  getEntitlementSnapshot,
  checkRewind,
  recordUsage,
} from '../services/entitlements.js';
import {
  claimDailyStreak,
  likeConnection,
  listConnections,
  removeConnection,
  countPendingLikes,
  listPendingLikes,
  countConnections,
} from '../services/retention.js';
import { getStreak } from '../services/entitlements.js';
import {
  PLANS,
  PLAN_ORDER,
  FREE_LIMITS,
  STREAK_REWARDS,
  type EntitlementKey,
} from '@dirmegle/shared';

const likeSchema = z.object({
  userId: z.string().min(1),
  matchId: z.string().optional(),
  /** Client-reported duration; the server floor still applies as a spam gate. */
  matchDurationMs: z.coerce.number().int().min(0).default(0),
});

/**
 * Standard payment-required response. Always names the plan needed so the
 * client renders "Upgrade to Plus" without duplicating the entitlement table.
 */
function paymentRequired(reply: any, requiredPlan: string, reason: string) {
  return reply.code(402).send({
    error: 'payment_required',
    message: reason,
    requiredPlan,
    plan: PLANS[requiredPlan as keyof typeof PLANS] ?? null,
  });
}

export async function monetizationRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /api/plans
   * Public pricing. No auth — the pricing page must render for logged-out
   * visitors, who are the ones deciding whether to sign up at all.
   */
  fastify.get('/api/plans', async (_request, reply) => {
    return reply.send({
      plans: PLAN_ORDER.map((id) => PLANS[id]),
      freeLimits: FREE_LIMITS,
    });
  });

  /**
   * GET /api/me/entitlements
   * One call on app load: plan, status, and today's remaining allowances.
   */
  fastify.get('/api/me/entitlements', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const snapshot = getEntitlementSnapshot(payload.userId);

    return reply.send({
      ...snapshot,
      // Karma tier travels alongside but is explicitly NOT part of the plan —
      // the client renders them as two separate things for exactly this reason.
      karmaTier: payload.tier,
      savedConnections: countConnections(payload.userId),
      pendingLikes: countPendingLikes(payload.userId),
    });
  });

  /**
   * GET /api/me/can/:key
   * Generic capability probe, so new gated features need no new endpoint.
   */
  fastify.get<{ Params: { key: string } }>(
    '/api/me/can/:key',
    { preHandler: [verifyJWT] },
    async (request, reply) => {
      const payload = request.user as JWTPayload;
      const decision = can(payload.userId, request.params.key as EntitlementKey);
      return reply.send(decision);
    }
  );

  /**
   * POST /api/rewind
   * Metered on free (FREE_LIMITS.rewindsPerDay), unlimited on Plus.
   *
   * The counter increments only on an allowed call, so a user who hits the
   * wall isn't charged a rewind for the refusal.
   */
  fastify.post('/api/rewind', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const decision = checkRewind(payload.userId);

    if (!decision.allowed) {
      return paymentRequired(reply, decision.requiredPlan!, decision.reason!);
    }

    // Only meter the free lane; unlimited plans don't need a counter at all.
    if (decision.limit !== null) {
      recordUsage(payload.userId, 'rewind');
    }

    const after = checkRewind(payload.userId);
    return reply.send({
      ok: true,
      remaining: after.remaining,
      limit: after.limit,
    });
  });

  // ── Streaks ─────────────────────────────────────────────────────────────

  /**
   * GET /api/streak
   * Current streak state + the milestone ladder for the UI.
   */
  fastify.get('/api/streak', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const streak = getStreak(payload.userId);

    return reply.send({
      currentStreak: streak.current_streak,
      longestStreak: streak.longest_streak,
      totalDays: streak.total_days,
      lastClaimDate: streak.last_claim_date,
      claimedToday: streak.last_claim_date === new Date().toISOString().slice(0, 10),
      milestones: STREAK_REWARDS,
    });
  });

  /**
   * POST /api/streak/claim
   * Idempotent per UTC day. Called after a completed match, not on page load —
   * the streak means "you showed up and talked to someone".
   */
  fastify.post('/api/streak/claim', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const result = claimDailyStreak(payload.userId);
    return reply.send(result);
  });

  // ── The reconnect loop ──────────────────────────────────────────────────

  /**
   * POST /api/likes
   * "I'd talk to them again." A mutual like forms a connection immediately.
   */
  fastify.post('/api/likes', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const parsed = likeSchema.safeParse(request.body);

    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', details: parsed.error.issues });
    }

    const { userId, matchId, matchDurationMs } = parsed.data;
    const result = likeConnection(
      payload.userId,
      userId,
      matchId ?? null,
      matchDurationMs
    );

    if (result.error) {
      if (result.requiredPlan) {
        return paymentRequired(reply, result.requiredPlan, result.error);
      }
      return reply.code(400).send({ error: 'like_rejected', message: result.error });
    }

    return reply.send(result);
  });

  /**
   * GET /api/likes/pending
   * Free users get the honest COUNT; the names require `see_who_liked`.
   *
   * This is the highest-intent upgrade moment in the product and it stays
   * clean precisely because the number is real — we never inflate it.
   */
  fastify.get('/api/likes/pending', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const count = countPendingLikes(payload.userId);
    const decision = can(payload.userId, 'see_who_liked');

    if (!decision.allowed) {
      return reply.send({
        count,
        locked: true,
        requiredPlan: decision.requiredPlan,
        likes: [],
      });
    }

    return reply.send({
      count,
      locked: false,
      likes: listPendingLikes(payload.userId),
    });
  });

  /**
   * GET /api/connections
   * Your saved people — the reason to come back tomorrow.
   */
  fastify.get('/api/connections', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const plan = getPlan(payload.userId);
    const connections = listConnections(payload.userId);

    return reply.send({
      connections,
      total: connections.length,
      limit: plan === 'free' ? FREE_LIMITS.savedConnections : null,
    });
  });

  /**
   * DELETE /api/connections/:userId
   * Removing a connection is always free and always instant — a user must be
   * able to undo a connection as easily as they made it.
   */
  fastify.delete<{ Params: { userId: string } }>(
    '/api/connections/:userId',
    { preHandler: [verifyJWT] },
    async (request, reply) => {
      const payload = request.user as JWTPayload;
      const removed = removeConnection(payload.userId, request.params.userId);

      if (!removed) {
        return reply.code(404).send({ error: 'not_found', message: 'No such connection' });
      }
      return reply.send({ ok: true });
    }
  );
}

export default monetizationRoutes;
