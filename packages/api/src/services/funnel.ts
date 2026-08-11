/**
 * Funnel service — where we lose people, per channel.
 *
 * WHAT THIS ANSWERS THAT growth.ts CANNOT
 * ---------------------------------------
 * growth.ts counts who arrived and who is here now. It is blind to everyone who
 * left before registering, which at launch is ~97% of all traffic. This service
 * records an anonymous high-water mark per visitor so we can say, per channel:
 * "Reddit sends 400 people, 300 stay, 40 click start, 12 grant camera." That
 * sentence is the difference between fixing the page and fixing the channel.
 *
 * THE STORAGE MODEL — one row per visitor, not an event log
 * ---------------------------------------------------------
 * An event log is the obvious design and the wrong one here. It grows without
 * bound, needs a windowed rollup to answer any question, and — the real killer
 * — makes "did this visitor reach step N?" a scan instead of a lookup. Since we
 * only ever ask about the DEEPEST step a visitor reached, we store exactly that
 * and advance it monotonically. One row per visitor, updated in place: bounded
 * by visitors rather than by pageviews, and every funnel question becomes a
 * single indexed GROUP BY.
 *
 * The monotonic rule also encodes a product truth: a user who matches, hangs
 * up, and re-queues has NOT regressed. Without the high-water mark, normal
 * re-rolling would read as a catastrophic leak at `matched` and we would
 * "optimise" a funnel that was never broken.
 *
 * NEVER THROWS INTO A REQUEST PATH. Same posture as growth.ts: analytics that
 * can break a signup is worse than no analytics. Every public function here
 * swallows its errors and returns a safe value.
 */

import { getDatabase } from '../db/index.js';
import {
  FUNNEL_STEPS,
  FUNNEL_RETENTION_DAYS,
  ACTIVATION_SECONDS,
  stepDepth,
  normalizeChannel,
  type FunnelStep,
} from '@dirmegle/shared';

/**
 * NOTE ON `isAdvance` (shared/constants/funnel.ts): the monotonic rule it
 * expresses is enforced HERE by the SQL guard `WHERE excluded.depth >
 * funnel_visitors.depth`, not by a JS check. Doing it in the statement is what
 * makes it race-free — an application-side compare would be a read-modify-write
 * and could lose the deeper step under concurrency. The helper remains exported
 * for the frontend, which needs the same rule to avoid sending pointless
 * beacons for steps it has already reported.
 */

/** Shared defensive wrapper — a failing metric must never surface to a user. */
function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch (err) {
    console.error('[funnel] query failed:', (err as Error).message);
    return fallback;
  }
}

/**
 * Record that a visitor reached a step.
 *
 * Idempotent and monotonic in ONE statement. The `WHERE` clause on the upsert
 * is what makes it safe under concurrency: two racing requests (a `queued` and
 * a `matched` arriving together) cannot lose the deeper one, because SQLite
 * evaluates the guard against the committed row. A read-then-write in
 * application code would have exactly that race, and it would silently
 * under-report the bottom of the funnel — the part we care most about.
 *
 * `channel` is captured on first sight and then frozen (COALESCE keeps the
 * original), because first-touch is the only attribution that answers "was
 * that post worth it?".
 */
export function recordStep(input: {
  visitorId: string;
  step: FunnelStep;
  channel?: string | null;
  campaign?: string | null;
  landingPath?: string | null;
  userId?: string | null;
}): boolean {
  return safe(() => {
    if (!input.visitorId || stepDepth(input.step) < 0) return false;

    const db = getDatabase();
    const depth = stepDepth(input.step);
    const channel = input.channel ? normalizeChannel(input.channel) : null;

    db.prepare(
      `INSERT INTO funnel_visitors
         (visitor_id, step, depth, channel, campaign, landing_path, user_id, first_seen_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(visitor_id) DO UPDATE SET
         step         = excluded.step,
         depth        = excluded.depth,
         -- first-touch wins forever; later channels never overwrite it
         channel      = COALESCE(funnel_visitors.channel, excluded.channel),
         campaign     = COALESCE(funnel_visitors.campaign, excluded.campaign),
         landing_path = COALESCE(funnel_visitors.landing_path, excluded.landing_path),
         -- a user id, once known, is kept even if a later beacon omits it
         user_id      = COALESCE(excluded.user_id, funnel_visitors.user_id),
         updated_at   = datetime('now')
       WHERE excluded.depth > funnel_visitors.depth`
    ).run(
      input.visitorId,
      input.step,
      depth,
      channel,
      input.campaign ?? null,
      input.landingPath ?? null,
      input.userId ?? null
    );

    return true;
  }, false);
}

/**
 * Attach a user id to a visitor row at registration.
 *
 * Separate from recordStep because the join happens at a different moment than
 * a step advance, and because it must work even when the account is created at
 * a shallower depth than the visitor already reached (the WHERE guard above
 * would otherwise reject the write and we would lose the link).
 */
export function linkVisitorToUser(visitorId: string | null | undefined, userId: string): void {
  safe(() => {
    if (!visitorId) return;
    getDatabase()
      .prepare(
        `UPDATE funnel_visitors
            SET user_id = COALESCE(user_id, ?), updated_at = datetime('now')
          WHERE visitor_id = ?`
      )
      .run(userId, visitorId);
  }, undefined);
}

/**
 * SERVER-CERTIFIED STEPS — the bottom of the funnel.
 *
 * `matched` and `activated` are the two steps that prove the product actually
 * worked, which makes them the two an attacker would most want to forge: a fake
 * `activated` would corrupt the single metric the whole roadmap is steered by.
 * So they can only originate here, from an observed match row, and are never
 * accepted from a client. See CLIENT_REPORTABLE_STEPS.
 *
 * THE ID BRIDGE: the match lifecycle knows USER ids, while the funnel is keyed
 * by anonymous VISITOR id. `funnel_visitors.user_id` is the join, populated at
 * registration by linkVisitorToUser. Certification is therefore a targeted
 * UPDATE by user_id rather than an insert — a user with no funnel row (signed
 * up before this shipped, or cleared their storage) is simply skipped. We never
 * fabricate a row, because inventing a `land` we never observed would inflate
 * the top of the funnel and quietly flatter every conversion rate below it.
 */
function certifyByUserIds(userIds: Array<string | null | undefined>, step: FunnelStep): void {
  safe(() => {
    const ids = userIds.filter((u): u is string => !!u);
    if (ids.length === 0) return;

    const db = getDatabase();
    const depth = stepDepth(step);
    const stmt = db.prepare(
      `UPDATE funnel_visitors
          SET step = ?, depth = ?, updated_at = datetime('now')
        WHERE user_id = ? AND depth < ?`
    );
    // Monotonic guard lives in the WHERE clause, exactly as in recordStep, so a
    // replayed match report can never walk a visitor backwards.
    const tx = db.transaction((list: string[]) => {
      for (const id of list) stmt.run(step, depth, id, depth);
    });
    tx(ids);
  }, undefined);
}

/** A real conversation happened between these accounts. */
export function certifyMatched(userIds: Array<string | null | undefined>): void {
  certifyByUserIds(userIds, 'matched');
}

/**
 * Certify activation if the conversation was long enough to be real.
 *
 * Takes the duration rather than computing it, so the caller (which already
 * holds the match row and has already clamped its timestamps) stays the single
 * source of truth on timing. Below ACTIVATION_SECONDS this is a no-op: a
 * three-second skip is not a success and counting it as one would make a broken
 * matcher look healthy.
 */
export function certifyActivation(
  userIds: Array<string | null | undefined>,
  durationSeconds: number
): boolean {
  if (!Number.isFinite(durationSeconds) || durationSeconds < ACTIVATION_SECONDS) return false;
  certifyByUserIds(userIds, 'activated');
  return true;
}

/**
 * Mark that an account was created, from the registration path.
 *
 * Links the anonymous journey to the account first, then records the step, so
 * the whole pre-signup funnel for this person becomes attributable in one move.
 */
export function certifySignup(visitorId: string | null | undefined, userId: string): void {
  if (!visitorId) return;
  linkVisitorToUser(visitorId, userId);
  recordStep({ visitorId, step: 'signup', userId });
}

export interface FunnelStepRow {
  step: FunnelStep;
  label: string;
  reached: number;
  /** Share of everyone who landed. */
  ofTop: number;
  /** Share of the immediately preceding step — where the leak actually is. */
  ofPrev: number;
}

/**
 * The funnel, optionally sliced by channel.
 *
 * Counts visitors whose high-water depth is >= each step's depth, which is the
 * correct reading of a monotonic column: reaching `matched` necessarily means
 * you passed `cta`, even though only the deepest step is stored. This is why
 * the storage model is cheap — one integer answers every step's question.
 */
export function funnelReport(opts: { channel?: string; days?: number } = {}): {
  steps: FunnelStepRow[];
  biggestLeak: { step: FunnelStep; lostPct: number } | null;
} {
  return safe(
    () => {
      const db = getDatabase();
      const days = Math.max(1, Math.min(opts.days ?? 7, 90));
      const params: unknown[] = [`-${days} days`];
      let channelClause = '';
      if (opts.channel) {
        channelClause = ' AND channel = ?';
        params.push(normalizeChannel(opts.channel));
      }

      const rows = db
        .prepare(
          `SELECT depth, COUNT(*) AS n
             FROM funnel_visitors
            WHERE first_seen_at >= datetime('now', ?)${channelClause}
            GROUP BY depth`
        )
        .all(...params) as Array<{ depth: number; n: number }>;

      // Turn "how many STOPPED at depth d" into "how many REACHED depth d" by
      // summing the tail. One pass, no N queries.
      const atDepth = new Array(FUNNEL_STEPS.length).fill(0);
      for (const r of rows) {
        if (r.depth >= 0 && r.depth < atDepth.length) atDepth[r.depth] = r.n;
      }
      const reached = new Array(FUNNEL_STEPS.length).fill(0);
      let running = 0;
      for (let i = atDepth.length - 1; i >= 0; i--) {
        running += atDepth[i];
        reached[i] = running;
      }

      const top = reached[0] || 0;
      const steps: FunnelStepRow[] = FUNNEL_STEPS.map((step, i) => ({
        step,
        label: step,
        reached: reached[i],
        ofTop: top > 0 ? reached[i] / top : 0,
        ofPrev: i === 0 ? 1 : reached[i - 1] > 0 ? reached[i] / reached[i - 1] : 0,
      }));

      // The single most valuable output: which transition loses the most people.
      // Reported as the step being ENTERED, with the share lost getting there.
      let biggestLeak: { step: FunnelStep; lostPct: number } | null = null;
      for (let i = 1; i < steps.length; i++) {
        // Ignore steps with no meaningful sample — a 100% drop from 2 visitors
        // is noise, and chasing it would waste the exact attention this report
        // exists to direct.
        if (reached[i - 1] < 20) continue;
        const lost = 1 - steps[i].ofPrev;
        if (!biggestLeak || lost > biggestLeak.lostPct) {
          biggestLeak = { step: steps[i].step, lostPct: lost };
        }
      }

      return { steps, biggestLeak };
    },
    { steps: [], biggestLeak: null }
  );
}

/**
 * Per-channel conversion, ranked by the metric that matters.
 *
 * Channels are ranked by ACTIVATED visitors, not by landings. This is the
 * opinionated core of the whole file: a channel that sends 10,000 people who
 * never talk to anyone is worth less than one that sends 200 who do, and
 * ranking by traffic would tell us to do more of the worthless thing. The
 * trickle planner reads this to decide where to spend its next post.
 */
export function channelReport(days = 14): Array<{
  channel: string;
  landed: number;
  activated: number;
  signups: number;
  activationRate: number;
}> {
  return safe(() => {
    const db = getDatabase();
    const activatedDepth = stepDepth('activated');
    const signupDepth = stepDepth('signup');

    return db
      .prepare(
        `SELECT COALESCE(channel, 'direct') AS channel,
                COUNT(*)                                            AS landed,
                SUM(CASE WHEN depth >= ? THEN 1 ELSE 0 END)         AS activated,
                SUM(CASE WHEN depth >= ? THEN 1 ELSE 0 END)         AS signups
           FROM funnel_visitors
          WHERE first_seen_at >= datetime('now', ?)
          GROUP BY COALESCE(channel, 'direct')
          ORDER BY activated DESC, landed DESC`
      )
      .all(activatedDepth, signupDepth, `-${days} days`)
      .map((r: any) => ({
        channel: r.channel as string,
        landed: r.landed as number,
        activated: r.activated as number,
        signups: r.signups as number,
        activationRate: r.landed > 0 ? r.activated / r.landed : 0,
      }));
  }, []);
}

/**
 * Drop rows past the retention window.
 *
 * Data minimisation as an engineering habit, not a compliance checkbox: an
 * anonymous row we no longer use is pure liability.
 */
export function pruneFunnel(): number {
  return safe(() => {
    const res = getDatabase()
      .prepare(`DELETE FROM funnel_visitors WHERE first_seen_at < datetime('now', ?)`)
      .run(`-${FUNNEL_RETENTION_DAYS} days`);
    return res.changes ?? 0;
  }, 0);
}
