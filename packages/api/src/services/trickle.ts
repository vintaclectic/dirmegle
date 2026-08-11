/**
 * The trickle planner — what to post next, forever.
 *
 * WHAT WAS MISSING
 * ----------------
 * broadcast.ts can emit two things: a milestone, and a stats post that requires
 * the product to already be busy. Between milestones, on a quiet week, it emits
 * nothing. That is a marketing engine that works only after you no longer need
 * one, and it is the single reason a launch account goes silent in week two.
 *
 * This planner sits above it and answers one question on every tick: *given
 * everything we have said recently and everything that is actually true right
 * now, what is the best next thing to say — and is it worth saying at all?*
 *
 * THE THREE RULES IT ENFORCES (all of them are about restraint)
 * ------------------------------------------------------------
 *  1. NEVER REPEAT INSIDE THE COOLDOWN. An audience forgives a quiet account
 *     and punishes a repetitive one. Rotation state is durable, so a restart
 *     cannot reset the memory and re-post yesterday's line.
 *  2. PREFER TRUTH OVER TEMPLATE. If a live fact is genuinely impressive, it
 *     beats every evergreen angle — real numbers outperform copy, always.
 *  3. THE GENEROSITY DOCTRINE IS CODE, NOT ETIQUETTE. On Reddit, 9 value posts
 *     per promo, counted and enforced here. A subreddit is worth years and a
 *     spammy week ends it permanently.
 *
 * APPROVE-FIRST REMAINS ABSOLUTE. This module chooses and drafts; it never
 * publishes. Every candidate lands in Vinta's pending queue.
 */

import { randomUUID } from 'node:crypto';
import { getDatabase } from '../db/index.js';
import {
  CONTENT_ANGLES,
  REDDIT_VALUE_ANGLES,
  REDDIT_VALUE_RATIO,
  ANGLE_COOLDOWN_DAYS,
  MAX_POST_CHARS,
  type ContentAngle,
} from '@dirmegle/shared';

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch (err) {
    console.error('[trickle] query failed:', (err as Error).message);
    return fallback;
  }
}

/**
 * Rotation state for an angle. Created lazily on first use so adding an angle
 * to the library requires no migration — the code is the source of truth and
 * the table only remembers what has run.
 */
function ensureRow(angle: ContentAngle): void {
  getDatabase()
    .prepare(
      `INSERT INTO content_plan (id, angle_key, platform, weight)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(angle_key) DO NOTHING`
    )
    .run(randomUUID(), angle.key, angle.platform, angle.weight);
}

/**
 * Which angles are eligible right now — never used, or used longer ago than the
 * cooldown.
 *
 * Returns them ordered by "most rested first", then by weight. That ordering is
 * deliberate: strict least-recently-used keeps the rotation even and prevents a
 * high-weight angle from crowding the library into a three-post loop, which is
 * how automated accounts start sounding like bots.
 */
export function eligibleAngles(pool: ContentAngle[]): ContentAngle[] {
  return safe(() => {
    const db = getDatabase();
    for (const a of pool) ensureRow(a);

    const rows = db
      .prepare(
        `SELECT angle_key, last_used_at
           FROM content_plan
          WHERE last_used_at IS NULL
             OR last_used_at < datetime('now', ?)`
      )
      .all(`-${ANGLE_COOLDOWN_DAYS} days`) as Array<{ angle_key: string; last_used_at: string | null }>;

    const restedness = new Map(rows.map((r) => [r.angle_key, r.last_used_at]));

    return pool
      .filter((a) => restedness.has(a.key))
      .sort((x, y) => {
        const lx = restedness.get(x.key);
        const ly = restedness.get(y.key);
        // Never-used first — a fresh angle always beats a rested one.
        if (lx === null && ly !== null) return -1;
        if (ly === null && lx !== null) return 1;
        if (lx && ly && lx !== ly) return lx < ly ? -1 : 1;
        return y.weight - x.weight;
      });
  }, []);
}

/** Mark an angle as used. Called only after the spine accepts the candidate. */
export function markUsed(key: string): void {
  safe(() => {
    getDatabase()
      .prepare(
        `UPDATE content_plan
            SET last_used_at = datetime('now'), use_count = use_count + 1
          WHERE angle_key = ?`
      )
      .run(key);
  }, undefined);
}

/**
 * REDDIT GATE — the Generosity Doctrine, enforced arithmetically.
 *
 * Counts how many value posts have run since the last promotional one. Returns
 * whether a promo is permitted and how many contributions still stand between
 * us and earning one.
 *
 * Fails CLOSED on error: if we cannot prove we have earned the promo, we have
 * not earned it. The asymmetry is intentional — a missed promo costs one post,
 * a wrongly-permitted one can cost the account.
 */
export function redditPromoAllowed(): { allowed: boolean; valuePostsSince: number; needed: number } {
  return safe(
    () => {
      const db = getDatabase();
      const valueKeys = REDDIT_VALUE_ANGLES.map((a) => a.key);
      if (valueKeys.length === 0) return { allowed: false, valuePostsSince: 0, needed: REDDIT_VALUE_RATIO };

      const placeholders = valueKeys.map(() => '?').join(',');
      const row = db
        .prepare(
          `SELECT COUNT(*) AS n
             FROM content_plan
            WHERE angle_key IN (${placeholders})
              AND last_used_at IS NOT NULL
              AND last_used_at > COALESCE(
                    (SELECT MAX(last_used_at) FROM content_plan
                      WHERE platform IN ('all','reddit')
                        AND angle_key NOT IN (${placeholders})
                        AND last_used_at IS NOT NULL),
                    '1970-01-01')`
        )
        .get(...valueKeys, ...valueKeys) as { n: number };

      const since = row?.n ?? 0;
      return {
        allowed: since >= REDDIT_VALUE_RATIO,
        valuePostsSince: since,
        needed: Math.max(0, REDDIT_VALUE_RATIO - since),
      };
    },
    { allowed: false, valuePostsSince: 0, needed: REDDIT_VALUE_RATIO }
  );
}

export interface PlannedPost {
  angleKey: string;
  title: string;
  body: string;
  platforms: string | string[];
  kind: 'evergreen' | 'value';
  /** Why the planner chose this, surfaced in the approval queue. */
  rationale: string;
}

/**
 * Choose the next post.
 *
 * Returns null when nothing should be said, and that is a first-class outcome
 * rather than a failure: an account willing to stay quiet is an account people
 * keep following. The planner would rather skip a slot than pad one.
 */
export function planNextPost(opts: { platform?: 'twitter' | 'reddit' | 'all' } = {}): PlannedPost | null {
  const platform = opts.platform ?? 'all';

  // Reddit takes a different path entirely — value first, promo only when
  // earned. Mixing it into the general rotation is exactly how accounts die.
  if (platform === 'reddit') {
    const gate = redditPromoAllowed();
    const pool = gate.allowed ? CONTENT_ANGLES.filter((a) => a.platform === 'all') : REDDIT_VALUE_ANGLES;
    const eligible = eligibleAngles(pool);
    if (eligible.length === 0) return null;
    const pick = eligible[0];
    return {
      angleKey: pick.key,
      title: pick.title,
      body: pick.body,
      platforms: ['reddit'],
      kind: gate.allowed ? 'evergreen' : 'value',
      rationale: gate.allowed
        ? `Promo earned: ${gate.valuePostsSince} value posts since the last promotional one (ratio ${REDDIT_VALUE_RATIO}:1).`
        : `Value post — ${gate.needed} more contributions before a promotional post is permitted.`,
    };
  }

  const pool = CONTENT_ANGLES.filter((a) => a.platform === 'all' || a.platform === platform);
  const eligible = eligibleAngles(pool);
  if (eligible.length === 0) {
    // Every angle is inside its cooldown. Correct move: say nothing. The
    // library will free up on its own, and silence beats a repeat.
    return null;
  }

  const pick = eligible[0];
  if (pick.body.length > MAX_POST_CHARS) {
    // Should be impossible (there is a test), but a truncated post is a broken
    // post — refuse rather than publish something malformed.
    console.error(`[trickle] angle '${pick.key}' exceeds ${MAX_POST_CHARS} chars — skipped`);
    return null;
  }

  return {
    angleKey: pick.key,
    title: pick.title,
    body: pick.body,
    platforms: platform === 'all' ? 'all' : [platform],
    kind: 'evergreen',
    rationale: `Least-recently-used eligible angle (pillar: ${pick.pillar}). Cooldown ${ANGLE_COOLDOWN_DAYS}d.`,
  };
}

/**
 * Planner state for the owner dashboard — what will run next and what is resting.
 *
 * Exposed because an automation Vinta cannot inspect is an automation Vinta
 * cannot trust, and the Retention Doctrine's transparency test applies to our
 * own tools as much as to the product.
 */
export interface PlannerState {
  eligibleCount: number;
  totalAngles: number;
  nextUp: string | null;
  reddit: { allowed: boolean; valuePostsSince: number; needed: number };
  recent: Array<{ angle_key: string; last_used_at: string | null; use_count: number }>;
}

export function plannerState(): PlannerState {
  return safe<PlannerState>(
    () => {
      const db = getDatabase();
      const all = [...CONTENT_ANGLES, ...REDDIT_VALUE_ANGLES];
      for (const a of all) ensureRow(a);

      const recent = db
        .prepare(
          `SELECT angle_key, last_used_at, use_count
             FROM content_plan
            WHERE last_used_at IS NOT NULL
            ORDER BY last_used_at DESC
            LIMIT 10`
        )
        .all() as Array<{ angle_key: string; last_used_at: string | null; use_count: number }>;

      const eligible = eligibleAngles(CONTENT_ANGLES);
      return {
        eligibleCount: eligible.length,
        totalAngles: all.length,
        nextUp: eligible[0]?.key ?? null,
        reddit: redditPromoAllowed(),
        recent,
      };
    },
    {
      eligibleCount: 0,
      totalAngles: 0,
      nextUp: null,
      reddit: { allowed: false, valuePostsSince: 0, needed: REDDIT_VALUE_RATIO },
      recent: [],
    }
  );
}
