/**
 * Internal match persistence — the bridge from signaling's Redis rooms into
 * the durable `matches` table.
 *
 * WHY THIS FILE HAS TO EXIST
 * --------------------------
 * The signaling server owns match lifecycle, but it is deliberately Redis-only:
 * rooms live in memory, get mirrored to Redis, and are DELETED the moment a
 * match ends. That is the right design for realtime — but it means that until
 * now *nothing ever wrote a row to the `matches` table*, while four separate
 * consumers read from it:
 *
 *   - referral qualification  (matches of real length across distinct days)
 *   - growth.inMatchNow()     ("the room is warm" signal)
 *   - growth snapshot         (matchesToday / matches7d)
 *   - broadcast copy          (the numbers in a social post)
 *
 * Every one of those silently returned zero. Referral payouts could therefore
 * NEVER qualify, which meant the entire invite loop — the core viral mechanic —
 * was mathematically incapable of paying anyone. A referral system that cannot
 * pay out is worse than none: it makes a promise to users that the code cannot
 * keep. This route closes that gap.
 *
 * SECURITY POSTURE
 * ----------------
 * This endpoint writes the table that referral rewards are computed from, so
 * forging a request here is equivalent to minting free subscription time. It is
 * therefore service-to-service ONLY, gated by a shared secret compared in
 * constant time, and it fails CLOSED: if INTERNAL_API_TOKEN is unset the route
 * refuses every request rather than defaulting open. It is never called by a
 * browser and CORS is irrelevant to it.
 *
 * Durations are recomputed server-side from the supplied timestamps and clamped,
 * because a compromised or buggy signaling node must not be able to claim a
 * 40-hour match to satisfy a referral's duration floor.
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { getDatabase } from '../db/index.js';
import { qualifyUser } from '../services/growth.js';
import { certifyMatched, certifyActivation } from '../services/funnel.js';

/**
 * Service-to-service gate. Fails closed when INTERNAL_API_TOKEN is unset.
 *
 * Separate from OWNER_API_TOKEN on purpose: the signaling node needs to write
 * matches but must never be able to read the business dashboard. Two secrets,
 * least privilege, so leaking the one that lives on the chattiest box doesn't
 * hand over the growth numbers.
 */
function requireInternal(request: FastifyRequest, reply: FastifyReply): boolean {
  const expected = process.env.INTERNAL_API_TOKEN;
  const provided = request.headers['x-internal-token'];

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

/** A match is at most this long before we treat the report as bogus. */
const MAX_MATCH_HOURS = 12;

const matchSchema = z.object({
  matchId: z.string().min(4).max(64),
  mode: z.string().min(1).max(32),
  /** User ids in the room. Stored as a JSON array, matching the read pattern. */
  participants: z.array(z.string().min(1).max(64)).max(16),
  startedAt: z.string().datetime().nullable().optional(),
  endedAt: z.string().datetime().nullable().optional(),
});

export async function internalMatchRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * POST /internal/matches/ended
   *
   * Record a completed match. Idempotent on match id: signaling may retry, and
   * a disconnect can race a room teardown, so a duplicate report must update
   * the existing row rather than create a second one. Referral qualification
   * counts rows, so a double-insert would be a direct path to double payouts.
   */
  fastify.post(
    '/internal/matches/ended',
    { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } },
    async (request, reply) => {
      if (!requireInternal(request, reply)) return;

      const parsed = matchSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'invalid_payload', detail: parsed.error.issues });
      }

      const { matchId, mode, participants } = parsed.data;
      const endedAt = parsed.data.endedAt ?? new Date().toISOString();

      /*
       * Trust the timestamps only as far as they are self-consistent. A start
       * after the end, or a match longer than MAX_MATCH_HOURS, is treated as a
       * missing start time rather than rejected outright — we would rather
       * record the match with an unknown duration (and have it fail the
       * referral duration floor) than lose the row entirely, because the row is
       * also what powers the honest "matches today" counter.
       */
      let startedAt = parsed.data.startedAt ?? null;
      if (startedAt) {
        const s = Date.parse(startedAt);
        const e = Date.parse(endedAt);
        const span = e - s;
        if (!Number.isFinite(span) || span < 0 || span > MAX_MATCH_HOURS * 3600_000) {
          startedAt = null;
        }
      }

      try {
        const db = getDatabase();
        db.prepare(
          `INSERT INTO matches (id, mode, status, participants, started_at, ended_at)
           VALUES (?, ?, 'ended', ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             status = 'ended',
             participants = excluded.participants,
             started_at = COALESCE(matches.started_at, excluded.started_at),
             ended_at = COALESCE(excluded.ended_at, matches.ended_at)`
        ).run(matchId, mode, JSON.stringify(participants), startedAt, endedAt);

        /*
         * A completed match is the definition of "this account did something
         * real", which is the denominator that makes channel comparison
         * honest. qualifyUser is idempotent, so replays cost nothing.
         */
        for (const userId of participants) {
          qualifyUser(userId);
        }

        /*
         * FUNNEL CERTIFICATION — the bottom two steps, which no client is
         * allowed to assert. `matched` is unconditional; `activated` requires
         * the conversation to have lasted ACTIVATION_SECONDS, computed from the
         * SAME clamped timestamps used above so a bogus duration cannot buy an
         * activation. Random video chat has a large instant-skip rate by
         * nature, and counting those as successes would make a broken matcher
         * look healthy — which is precisely the failure this step exists to
         * detect.
         */
        certifyMatched(participants);
        if (startedAt) {
          const seconds = (Date.parse(endedAt) - Date.parse(startedAt)) / 1000;
          certifyActivation(participants, seconds);
        }

        return reply.send({ ok: true, matchId });
      } catch (err) {
        request.log.error({ err }, 'failed to persist match');
        // Signaling must never be blocked by our storage problems.
        return reply.code(500).send({ error: 'persist_failed' });
      }
    }
  );

  /**
   * POST /internal/matches/started
   *
   * Optional early write so `inMatchNow()` reflects live rooms. Kept separate
   * from the ended report because a match that never cleanly ends (both peers
   * vanish) should still have existed in the record.
   */
  fastify.post(
    '/internal/matches/started',
    { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } },
    async (request, reply) => {
      if (!requireInternal(request, reply)) return;

      const parsed = matchSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'invalid_payload' });
      }
      const { matchId, mode, participants } = parsed.data;
      const startedAt = parsed.data.startedAt ?? new Date().toISOString();

      try {
        const db = getDatabase();
        db.prepare(
          `INSERT INTO matches (id, mode, status, participants, started_at)
           VALUES (?, ?, 'active', ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             status = CASE WHEN matches.status = 'ended' THEN 'ended' ELSE 'active' END,
             participants = excluded.participants,
             started_at = COALESCE(matches.started_at, excluded.started_at)`
        ).run(matchId, mode, JSON.stringify(participants), startedAt);
        return reply.send({ ok: true, matchId });
      } catch (err) {
        request.log.error({ err }, 'failed to persist match start');
        return reply.code(500).send({ error: 'persist_failed' });
      }
    }
  );
}

export default internalMatchRoutes;
