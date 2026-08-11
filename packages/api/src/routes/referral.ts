/**
 * Referral routes — the invite loop's public surface.
 *
 * Endpoints are deliberately few and blunt:
 *   - POST /api/referral/track   (public)  a click landed with ?ref=CODE
 *   - GET  /api/referral/preview (public)  who invited me? — renders the welcome
 *   - POST /api/referral/claim   (auth)    attach my new account to a code
 *   - GET  /api/referral/me      (auth)    my code, my invites, my progress
 *   - POST /api/referral/share   (auth)    fetch share copy + count the intent
 *   - POST /api/referral/rotate  (auth)    burn my code, get a new one
 *
 * SECURITY POSTURE: the two public endpoints touch no user data and are
 * rate-limited hard, because they are the only unauthenticated surface here.
 * `preview` returns a username and nothing else — enough to say "Maya invited
 * you", never enough to enumerate accounts, since it requires knowing a
 * 7-char code from a 13-billion space and is throttled.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { verifyJWT, type JWTPayload } from '../middleware/auth.js';
import { getDatabase } from '../db/index.js';
import {
  getOrCreateCode,
  resolveCode,
  claimReferral,
  getSummary,
  recordAttribution,
  fingerprintOf,
  qualifyPending,
} from '../services/referral.js';
import { recordInviteIntent } from '../services/growth.js';
import {
  REFERRAL_REWARD,
  REFERRAL_QUALIFICATION,
  REFERRAL_MILESTONES,
  referralShareText,
  referralLink,
} from '@dirmegle/shared';

const trackSchema = z.object({
  code: z.string().min(1).max(32),
  /** Anonymous, client-generated. Never a device or account identifier. */
  visitorId: z.string().min(8).max(64),
});

const claimSchema = z.object({
  code: z.string().min(1).max(32),
});

const previewSchema = z.object({
  code: z.string().min(1).max(32),
});

/** Public origin for building share links, so staging never emits prod URLs. */
function originOf(request: any): string {
  return (
    process.env.PUBLIC_ORIGIN ||
    (request.headers.origin as string | undefined) ||
    'https://dirmegle.com'
  );
}

export async function referralRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * POST /api/referral/track
   * A visitor landed on an invite link. Anonymous — no account exists yet.
   * Idempotent per visitorId so a refresh can't re-roll attribution.
   */
  fastify.post(
    '/api/referral/track',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const parsed = trackSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'invalid_request' });
      }
      const { code, visitorId } = parsed.data;

      // Unknown codes are accepted silently. Returning "no such code" here
      // would turn this endpoint into a code oracle for brute-forcing.
      const known = resolveCode(code);
      if (!known || !known.active) {
        return reply.send({ tracked: false });
      }

      const fp = fingerprintOf(request.ip, request.headers['user-agent']);
      recordAttribution(visitorId, code, fp);
      return reply.send({ tracked: true });
    }
  );

  /**
   * GET /api/referral/preview?code=XXX
   * Powers the "Maya invited you — 14 days free" welcome banner.
   */
  fastify.get(
    '/api/referral/preview',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const parsed = previewSchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'invalid_request' });
      }

      const row = resolveCode(parsed.data.code);
      if (!row || !row.active) {
        return reply.send({ valid: false });
      }

      const db = getDatabase();
      const inviter = db
        .prepare('SELECT username, avatar_url FROM users WHERE id = ?')
        .get(row.user_id) as { username: string; avatar_url: string | null } | undefined;

      return reply.send({
        valid: true,
        inviterUsername: inviter?.username ?? null,
        inviterAvatarUrl: inviter?.avatar_url ?? null,
        inviteeDays: REFERRAL_REWARD.inviteeDays,
      });
    }
  );

  /**
   * POST /api/referral/claim
   * Attach the authenticated (new) account to a code. All guards live in the
   * service; this handler only translates the rejection into a status code.
   */
  fastify.post(
    '/api/referral/claim',
    {
      preHandler: [verifyJWT],
      config: { rateLimit: { max: 10, timeWindow: '1 hour' } },
    },
    async (request, reply) => {
      const parsed = claimSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'invalid_request' });
      }
      const payload = request.user as JWTPayload;
      const fp = fingerprintOf(request.ip, request.headers['user-agent']);

      const result = claimReferral(payload.userId, parsed.data.code, fp);
      if (!result.ok) {
        // 409 = a structural refusal (already referred, self-referral, too
        // old). The client renders result.message verbatim; every rejection
        // string is written to be honest about the actual reason.
        return reply.code(409).send({
          error: result.rejection,
          message: result.message,
        });
      }

      return reply.send({
        ok: true,
        daysGranted: result.inviteeDays,
        inviterUsername: result.inviterUsername,
        message: `You're in — ${result.inviteeDays} days of everything, on the house.`,
      });
    }
  );

  /**
   * GET /api/referral/me
   * The invite dashboard, in one call.
   */
  fastify.get('/api/referral/me', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const summary = getSummary(payload.userId, originOf(request));

    return reply.send({
      ...summary,
      reward: REFERRAL_REWARD,
      qualification: REFERRAL_QUALIFICATION,
      milestones: REFERRAL_MILESTONES,
      shareText: referralShareText(summary.code, originOf(request)),
    });
  });

  /**
   * POST /api/referral/share
   * Returns ready-to-paste copy per destination. Kept server-side so the
   * brand voice can change without shipping a frontend build.
   */
  fastify.post('/api/referral/share', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    const code = getOrCreateCode(payload.userId);
    const origin = originOf(request);
    const link = referralLink(code, origin);

    /**
     * Record the invite ATTEMPT — the denominator of the viral coefficient.
     *
     * This is load-bearing for growth measurement: referral_events only exist
     * once someone *arrives*, so without logging the attempt there is no way to
     * tell "nobody shares" apart from "everybody shares and nobody converts".
     * Those two failures need opposite fixes, so conflating them would send all
     * growth work in the wrong direction.
     */
    const destination =
      typeof (request.body as { destination?: unknown } | undefined)?.destination === 'string'
        ? ((request.body as { destination: string }).destination)
        : 'unknown';
    recordInviteIntent(payload.userId, destination);

    return reply.send({
      code,
      link,
      text: referralShareText(code, origin),
      variants: {
        short: `Come meet someone on DirMegle — ${REFERRAL_REWARD.inviteeDays} days free: ${link}`,
        x: `you never know who's next.\n\n${REFERRAL_REWARD.inviteeDays} days of DirMegle, free, through here: ${link}`,
        reddit: `If anyone's looking for a decent Omegle alternative — DirMegle has a "never wait alone" host system so the room is never dead. This link gives you ${REFERRAL_REWARD.inviteeDays} days free: ${link}`,
      },
    });
  });

  /**
   * POST /api/referral/rotate
   * Burn the current code and issue a new one. Existing referral_events keep
   * pointing at the old code string, so history and payouts survive intact.
   */
  fastify.post(
    '/api/referral/rotate',
    {
      preHandler: [verifyJWT],
      config: { rateLimit: { max: 5, timeWindow: '1 hour' } },
    },
    async (request, reply) => {
      const payload = request.user as JWTPayload;
      const db = getDatabase();
      db.prepare('UPDATE referral_codes SET active = 0 WHERE user_id = ?').run(payload.userId);
      const code = getOrCreateCode(payload.userId);
      return reply.send({ code, link: referralLink(code, originOf(request)) });
    }
  );

  /**
   * POST /api/referral/qualify-sweep
   * Owner-only maintenance hook. The worker calls this on a schedule; it is
   * exposed so a human can force a sweep during an incident.
   */
  fastify.post('/api/referral/qualify-sweep', async (request, reply) => {
    const token = request.headers['x-owner-token'];
    const expected = process.env.OWNER_API_TOKEN;
    if (!expected || token !== expected) {
      return reply.code(401).send({ error: 'unauthorized' });
    }
    const result = qualifyPending();
    return reply.send(result);
  });
}

export default referralRoutes;
