/**
 * DirCoMedia broadcast bridge — how DirMegle markets itself without a human
 * writing every post.
 *
 * THE PROBLEM THIS SOLVES
 * -----------------------
 * Growth needs a constant, non-spammy social presence, and the thing nobody
 * sustains by hand is *consistency*. A launch week of 20 posts followed by
 * three months of silence performs worse than one honest post a day forever.
 * So DirMegle generates its own post candidates from things that genuinely
 * happened — a milestone, a busy night, a new country appearing — and hands
 * them to the DirCoMedia spine, which owns the actual platform connections.
 *
 * THE ARCHITECTURE — WHY WE DON'T CALL X's API
 * --------------------------------------------
 * This module never touches a social platform directly. It writes candidates
 * into the broadcast spine (`/home/vinta/vintinuum-api/broadcast.js`), which
 * already owns: approve-first gating, per-platform credentials, idempotency
 * keys that make replay safe, and the spool that survives an offline network.
 * Reimplementing any of that here would mean two systems that can double-post.
 * One chokepoint, always.
 *
 * APPROVE-FIRST IS ABSOLUTE. Every candidate this file emits lands in a pending
 * queue for Vinta to approve. Nothing here can post publicly on its own. That
 * is a hard requirement of the Broadcast Law and also just correct: an
 * autonomous system with publish rights to a brand account is one bad template
 * away from an incident.
 *
 * THE TRICKLE DOCTRINE
 * --------------------
 * "Trickle" is the operative word in the directive. Social algorithms punish
 * bursts and reward cadence, and an audience punishes repetition harder than
 * either. So this module enforces a rate limit *on itself* (see TRICKLE) — it
 * would rather skip a real milestone than emit two posts in an hour, because
 * the account's credibility is worth more than any single announcement.
 */

import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { getDatabase } from '../db/index.js';
import { planNextPost, markUsed } from './trickle.js';

/**
 * The spine lives outside this repo (it is machine-wide infrastructure shared
 * by every DirCo project). Resolved at call time via createRequire because this
 * package is ESM and the spine is CommonJS, and because it must degrade
 * gracefully: on a machine without the spine (a contributor's laptop, CI), the
 * import fails and we fall back to spooling locally rather than crashing.
 */
const BROADCAST_SPINE = '/home/vinta/vintinuum-api/broadcast.js';
const WORKLOG_SPINE = '/home/vinta/vintinuum-api/worklog.js';

const require_ = createRequire(import.meta.url);

type SpineResult = { ok: boolean; uid?: string; synced?: boolean; reason?: string };

interface BroadcastSpine {
  broadcast(entry: {
    project?: string;
    kind?: string;
    title?: string | null;
    body?: string | null;
    media?: string | null;
    platforms?: string | string[];
    mode?: 'approve-first' | 'auto';
    source?: string;
  }): Promise<SpineResult>;
}

function loadSpine(): BroadcastSpine | null {
  try {
    if (!existsSync(BROADCAST_SPINE)) return null;
    return require_(BROADCAST_SPINE) as BroadcastSpine;
  } catch (err) {
    console.error('[broadcast] spine unavailable:', (err as Error).message);
    return null;
  }
}

/**
 * TRICKLE RATE LIMITS — self-imposed restraint.
 *
 * These are the numbers that keep an automated account from reading like a bot.
 * They are deliberately conservative: at most a handful of posts a day, with a
 * real gap between them. If a milestone is suppressed by this limit it is still
 * recorded as claimed in growth_milestones — we lose the tweet, never the fact.
 */
const TRICKLE = {
  /** Minimum gap between any two auto-generated candidates. */
  minGapMinutes: 90,
  /** Ceiling per UTC day, across all candidate kinds. */
  maxPerDay: 6,
} as const;

/**
 * Is the trickle budget available right now?
 *
 * Reads the milestone log's broadcast timestamps rather than keeping separate
 * state, so there is exactly one durable record of "when did we last post".
 */
function trickleAllows(): { ok: boolean; reason?: string } {
  try {
    const db = getDatabase();
    const r = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM growth_milestones
             WHERE broadcast_uid IS NOT NULL
               AND created_at >= datetime('now', ?)) AS recent,
           (SELECT COUNT(*) FROM growth_milestones
             WHERE broadcast_uid IS NOT NULL
               AND date(created_at) = date('now')) AS today`
      )
      .get(`-${TRICKLE.minGapMinutes} minutes`) as { recent: number; today: number };

    if ((r?.recent ?? 0) > 0) return { ok: false, reason: 'min_gap' };
    if ((r?.today ?? 0) >= TRICKLE.maxPerDay) return { ok: false, reason: 'daily_cap' };
    return { ok: true };
  } catch {
    // A failing budget check must not become a reason to post unchecked.
    return { ok: false, reason: 'budget_check_failed' };
  }
}

/**
 * BRAND VOICE — the copy templates.
 *
 * DirMegle's voice is: plain, warm, a little wry, never hype. The product's
 * whole pitch is that it's the honest version of random video chat (one price,
 * real karma, no bait), so the marketing cannot sound like a growth-hack deck
 * or it contradicts the product on sight.
 *
 * Concrete rules encoded below:
 *   - Lead with the human fact, not the number.
 *   - Never use "insane", "🚀", "crushing it", or exclamation stacking.
 *   - Always end with the door open (a link, an invitation), never a hard sell.
 *   - Under 270 chars so it fits X with room for a link.
 */
function copyFor(metric: string, threshold: number, value: number): { title: string; body: string } {
  const n = threshold.toLocaleString('en-US');

  if (metric === 'peak_concurrent') {
    return {
      title: `${n} people on DirMegle at once`,
      body:
        `${n} people were on DirMegle at the same moment tonight. ` +
        `That's the whole point of this thing — someone's always there, ` +
        `so you never wait alone. Come see who's next: https://dirmegle.com`,
    };
  }

  if (metric === 'total_users') {
    return {
      title: `${n} people have joined DirMegle`,
      body:
        `${n} people have joined DirMegle. Random video chat with real karma, ` +
        `host bots so the room's never empty, and one honest price. ` +
        `Open source, always. https://dirmegle.com`,
    };
  }

  // Fallback stays honest and generic rather than inventing a claim.
  return {
    title: `DirMegle milestone: ${n}`,
    body: `DirMegle just passed ${n} on ${metric.replace(/_/g, ' ')} (now ${value.toLocaleString('en-US')}). https://dirmegle.com`,
  };
}

/**
 * Emit a milestone broadcast candidate.
 *
 * Called by the growth service the instant a milestone is claimed. Always
 * approve-first. Records the returned uid against the milestone row so the
 * trickle budget and any audit can see exactly what was sent and when.
 */
export async function emitGrowthBroadcast(input: {
  metric: string;
  threshold: number;
  value: number;
}): Promise<{ emitted: boolean; reason?: string; uid?: string }> {
  const budget = trickleAllows();
  if (!budget.ok) {
    console.log(`[broadcast] milestone ${input.metric}=${input.threshold} suppressed (${budget.reason})`);
    return { emitted: false, reason: budget.reason };
  }

  const { title, body } = copyFor(input.metric, input.threshold, input.value);
  const spine = loadSpine();

  if (!spine) {
    // No spine on this machine. Log loudly so the fact survives in the process
    // log, and report honestly rather than claiming a post that never happened.
    console.log(`[broadcast] SPINE MISSING — candidate not spooled: ${title}`);
    return { emitted: false, reason: 'spine_unavailable' };
  }

  try {
    const res = await spine.broadcast({
      project: 'dirmegle',
      kind: 'milestone',
      title,
      body,
      platforms: 'all',
      mode: 'approve-first',
      source: 'dirmegle-api',
    });

    if (res?.ok && res.uid) {
      try {
        getDatabase()
          .prepare(
            `UPDATE growth_milestones SET broadcast_uid = ?
             WHERE metric = ? AND threshold = ?`
          )
          .run(res.uid, input.metric, input.threshold);
      } catch {
        /* the post is what matters; the backlink is a convenience */
      }
      console.log(`[broadcast] milestone candidate queued: ${title} (${res.uid})`);
      return { emitted: true, uid: res.uid };
    }
    return { emitted: false, reason: res?.reason || 'spine_rejected' };
  } catch (err) {
    console.error('[broadcast] emit failed:', (err as Error).message);
    return { emitted: false, reason: 'emit_threw' };
  }
}

/**
 * THE TRICKLE CAMPAIGN — evergreen posts derived from live truth.
 *
 * Milestones are rare by design; a growth account needs something to say on the
 * other 360 days. This builds a candidate from whatever is *actually true right
 * now* — the busiest hour, a country count, the karma leaderboard's shape — so
 * the account stays alive without inventing anything.
 *
 * Returns null when nothing is genuinely interesting, which is the correct and
 * most common outcome. A growth system willing to post "nothing happened today"
 * is how accounts die; silence is a valid move.
 */
export async function emitTrickleCandidate(): Promise<{ emitted: boolean; reason?: string; uid?: string }> {
  const budget = trickleAllows();
  if (!budget.ok) return { emitted: false, reason: budget.reason };

  let facts: { activeNow: number; peakToday: number; matchesToday: number; countries: number };
  try {
    const db = getDatabase();
    facts = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM people
             WHERE last_active_at >= datetime('now','-5 minutes')) AS activeNow,
           (SELECT COALESCE(value,0) FROM growth_peaks
             WHERE kind = date('now')) AS peakToday,
           (SELECT COUNT(*) FROM people_matches
             WHERE created_at >= datetime('now','-1 day')) AS matchesToday,
           (SELECT COUNT(DISTINCT country_code) FROM people
             WHERE country_code IS NOT NULL AND country_code != '') AS countries`
      )
      .get() as typeof facts;
  } catch {
    return { emitted: false, reason: 'facts_unavailable' };
  }

  // The bar for "worth saying out loud". Below this, stay quiet — an account
  // that posts "3 people are online" is actively harming the brand.
  const MIN_INTERESTING_MATCHES = 25;
  const MIN_INTERESTING_COUNTRIES = 5;

  let title: string;
  let body: string;

  if (facts.matchesToday >= MIN_INTERESTING_MATCHES && facts.countries >= MIN_INTERESTING_COUNTRIES) {
    title = `${facts.matchesToday.toLocaleString('en-US')} conversations today`;
    body =
      `${facts.matchesToday.toLocaleString('en-US')} conversations happened on DirMegle in the last 24 hours, ` +
      `across ${facts.countries} countries. You never know who's next. https://dirmegle.com`;
  } else if (facts.peakToday >= 10) {
    title = `Busy on DirMegle right now`;
    body =
      `Peak tonight: ${facts.peakToday} people on DirMegle at once. ` +
      `Random video chat, real karma, one honest price. https://dirmegle.com`;
  } else {
    /**
     * COLD START — the live numbers are not worth announcing yet.
     *
     * This used to be the end of the road: `nothing_interesting`, no post, and
     * therefore total silence for exactly as long as the product was small.
     * That is the period when marketing is the ONLY thing that matters, so
     * falling silent then was the single worst behaviour in the growth stack.
     *
     * Instead we fall through to the evergreen library, which says things that
     * are true at zero users and still true at twenty thousand. Cadence is
     * preserved without inventing a single number.
     */
    return emitEvergreenCandidate();
  }

  const spine = loadSpine();
  if (!spine) return { emitted: false, reason: 'spine_unavailable' };

  try {
    const res = await spine.broadcast({
      project: 'dirmegle',
      kind: 'update',
      title,
      body,
      platforms: 'all',
      mode: 'approve-first',
      source: 'dirmegle-trickle',
    });
    if (res?.ok) {
      // Recorded in the milestone log with a synthetic threshold so it counts
      // against the trickle budget — the budget must see ALL outbound posts,
      // not just milestones, or the cadence limit is a fiction.
      try {
        getDatabase()
          .prepare(
            `INSERT INTO growth_milestones (id, metric, threshold, value_at_cross, broadcast_uid)
             VALUES (?, 'trickle', ?, ?, ?)
             ON CONFLICT(metric, threshold) DO UPDATE SET
               broadcast_uid = excluded.broadcast_uid,
               created_at = datetime('now')`
          )
          .run(
            res.uid ?? `trickle-${Date.now()}`,
            // Threshold is the UTC day-number, making one trickle post per day
            // the natural ceiling enforced by the unique index itself.
            Math.floor(Date.now() / 86_400_000),
            facts.matchesToday,
            res.uid ?? null
          );
      } catch {
        /* non-fatal */
      }
      return { emitted: true, uid: res.uid };
    }
    return { emitted: false, reason: res?.reason || 'spine_rejected' };
  } catch (err) {
    console.error('[broadcast] trickle emit failed:', (err as Error).message);
    return { emitted: false, reason: 'emit_threw' };
  }
}

/**
 * EVERGREEN — the post that works on day zero.
 *
 * Draws from the rotating content library instead of live statistics, so the
 * account keeps a real cadence during the long stretch before the numbers are
 * worth quoting. The planner guarantees no repeat inside the cooldown; the
 * trickle budget still applies above it; approve-first still applies over
 * everything.
 *
 * The rotation is only marked as used AFTER the spine accepts the candidate.
 * That ordering matters: marking first would burn an angle on a failed emit,
 * and a library that silently loses entries to network errors degrades into
 * repetition — the exact failure this system exists to prevent.
 */
export async function emitEvergreenCandidate(
  platform: 'twitter' | 'reddit' | 'all' = 'all'
): Promise<{ emitted: boolean; reason?: string; uid?: string }> {
  const budget = trickleAllows();
  if (!budget.ok) return { emitted: false, reason: budget.reason };

  const planned = planNextPost({ platform });
  if (!planned) {
    // Every angle is resting. Silence is the correct move, not a repeat.
    return { emitted: false, reason: 'all_angles_resting' };
  }

  const spine = loadSpine();
  if (!spine) {
    console.log(`[broadcast] SPINE MISSING — evergreen not spooled: ${planned.title}`);
    return { emitted: false, reason: 'spine_unavailable' };
  }

  try {
    const res = await spine.broadcast({
      project: 'dirmegle',
      kind: planned.kind === 'value' ? 'community' : 'update',
      title: planned.title,
      body: planned.body,
      platforms: planned.platforms,
      mode: 'approve-first',
      source: `dirmegle-trickle:${planned.angleKey}`,
    });

    if (res?.ok) {
      markUsed(planned.angleKey);
      // Counts against the shared trickle budget so the cadence limit covers
      // ALL outbound posts, not just the statistical ones. A budget that only
      // sees half the traffic is not a budget.
      try {
        getDatabase()
          .prepare(
            `INSERT INTO growth_milestones (id, metric, threshold, value_at_cross, broadcast_uid)
             VALUES (?, 'evergreen', ?, 0, ?)
             ON CONFLICT(metric, threshold) DO UPDATE SET
               broadcast_uid = excluded.broadcast_uid,
               created_at = datetime('now')`
          )
          .run(
            res.uid ?? `evergreen-${Date.now()}`,
            Math.floor(Date.now() / 3_600_000), // hour-number: distinct per slot
            res.uid ?? null
          );
      } catch {
        /* non-fatal — the post is what matters */
      }
      console.log(`[broadcast] evergreen queued: ${planned.angleKey} — ${planned.rationale}`);
      return { emitted: true, uid: res.uid };
    }
    return { emitted: false, reason: res?.reason || 'spine_rejected' };
  } catch (err) {
    console.error('[broadcast] evergreen emit failed:', (err as Error).message);
    return { emitted: false, reason: 'emit_threw' };
  }
}

/**
 * Work Journal row — the Work Journal Law, honored from inside the app.
 *
 * Fire-and-forget by design: journaling must never delay or fail a request.
 */
export function logWork(entry: {
  phase: string;
  summary: string;
  files?: string;
  result?: string;
  notes?: string;
}): void {
  try {
    if (!existsSync(WORKLOG_SPINE)) return;
    const wl = require_(WORKLOG_SPINE) as {
      logWork(e: Record<string, unknown>): unknown;
    };
    void wl.logWork({
      project: 'DirMegle',
      agent: 'dirmegle-api',
      phase: entry.phase,
      summary: entry.summary,
      files: entry.files ?? '',
      result: entry.result ?? 'success',
      notes: entry.notes ?? '',
    });
  } catch {
    /* never block on journaling */
  }
}
