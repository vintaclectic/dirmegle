/**
 * Growth service — measurement, the concurrency ratchet, and milestone
 * broadcasting.
 *
 * WHAT THIS FILE IS FOR
 * ---------------------
 * DirMegle's objective is not a cumulative signup number; it is "as many users
 * active at any moment as possible, progressing upward, forever." That is a
 * concurrency problem, and concurrency is the one metric you cannot reconstruct
 * after the fact — `users.last_active_at` tells you about *now* and nothing
 * about last Tuesday at 3am. So this service samples concurrency on a timer,
 * ratchets the peaks, and keeps first-touch attribution so we can tell which
 * social channel actually filled the room.
 *
 * THE THREE THINGS IT OWNS
 *   1. SAMPLING     — write a concurrency row every minute, ratchet the peaks.
 *   2. ATTRIBUTION  — record where each user came from, once, at signup.
 *   3. BROADCASTING — when a milestone is crossed, hand DirCoMedia a tweet
 *                     candidate exactly once.
 *
 * DESIGN POSTURE: every function here is defensive to the point of paranoia
 * about two things — never throwing into a request path (a broken metric must
 * never break a signup), and never double-counting (every write is idempotent
 * on a natural key). Analytics that takes down the product is worse than no
 * analytics, and a growth number nobody trusts is worse than a missing one.
 */

import { randomUUID } from 'node:crypto';
import { getDatabase } from '../db/index.js';
import {
  ACTIVE_NOW_WINDOW_MINUTES,
  CONCURRENCY_RAW_RETENTION_DAYS,
  USER_MILESTONES,
  CONCURRENT_MILESTONES,
  VIRAL_WINDOW_DAYS,
  normalizeChannel,
  nextMilestone,
  type AcquisitionChannel,
  type PublicGrowthPulse,
  type GrowthSnapshot,
} from '@dirmegle/shared';
import { emitGrowthBroadcast } from './broadcast.js';

/** UTC minute key for the sample bucket. */
function minuteBucket(d = new Date()): string {
  return d.toISOString().slice(0, 16); // 'YYYY-MM-DDTHH:MM'
}

/** UTC date key. */
function dateKey(d = new Date()): string {
  return d.toISOString().slice(0, 10); // 'YYYY-MM-DD'
}

/**
 * Every read path in this file goes through here.
 *
 * A dashboard query that throws must never surface as a 500 on a page Vinta is
 * watching during a launch, and a counter that throws must never break the
 * landing page. Returning a fallback is strictly better than propagating.
 */
function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch (err) {
    console.error('[growth] query failed:', (err as Error).message);
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// 1. CONCURRENCY — the live count and the ratchet
// ---------------------------------------------------------------------------

/**
 * How many humans are on DirMegle right now.
 *
 * Derived from `users.last_active_at`, which `verifyJWT` refreshes on every
 * authenticated request — so this is real activity, never a guess, and never
 * padded. See the honesty note in growth.ts: an inflated live counter poisons
 * trust in every other number we show.
 */
export function activeNow(): number {
  return safe(() => {
    const db = getDatabase();
    const row = db
      .prepare(
        `SELECT COUNT(*) AS n FROM people
         WHERE last_active_at >= datetime('now', ?)`
      )
      .get(`-${ACTIVE_NOW_WINDOW_MINUTES} minutes`) as { n: number };
    return row?.n ?? 0;
  }, 0);
}

/** How many are currently inside a live match — the "room is warm" signal. */
export function inMatchNow(): number {
  return safe(() => {
    const db = getDatabase();
    const row = db
      .prepare(
        `SELECT COUNT(*) AS n FROM people_matches
         WHERE status = 'active' AND ended_at IS NULL`
      )
      .get() as { n: number };
    // Two participants per match is the product's shape.
    return (row?.n ?? 0) * 2;
  }, 0);
}

/**
 * Read a stored peak. `kind` is 'all_time' or a 'YYYY-MM-DD' key.
 */
export function getPeak(kind: string): number {
  return safe(() => {
    const db = getDatabase();
    const row = db
      .prepare('SELECT value FROM growth_peaks WHERE kind = ?')
      .get(kind) as { value: number } | undefined;
    return row?.value ?? 0;
  }, 0);
}

/**
 * Ratchet a peak upward. Never downward — that's the whole point.
 *
 * Written as a single conditional UPDATE plus an INSERT-OR-IGNORE so two
 * concurrent samplers cannot lose a higher value to a read-modify-write race.
 */
export function ratchetPeak(kind: string, value: number): boolean {
  return safe(() => {
    const db = getDatabase();
    db.prepare(
      `INSERT INTO growth_peaks (kind, value, reached_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(kind) DO NOTHING`
    ).run(kind, value);

    const res = db
      .prepare(
        `UPDATE growth_peaks
         SET value = ?, reached_at = datetime('now')
         WHERE kind = ? AND value < ?`
      )
      .run(value, kind, value);

    return res.changes > 0;
  }, false);
}

/**
 * Take one concurrency sample. Called by the worker on a timer.
 *
 * Idempotent on the minute bucket, so a restart mid-minute or two overlapping
 * timers cannot inflate the history. Also ratchets both peaks and checks the
 * concurrency milestone ladder, because the moment we hit a new high is exactly
 * the moment worth telling the world about.
 */
export function sampleConcurrency(): { bucket: string; active: number; newPeak: boolean } {
  const active = activeNow();
  const inMatch = inMatchNow();
  const bucket = minuteBucket();

  safe(() => {
    const db = getDatabase();
    db.prepare(
      `INSERT INTO concurrency_samples (bucket, active, in_match)
       VALUES (?, ?, ?)
       ON CONFLICT(bucket) DO UPDATE SET
         active = MAX(active, excluded.active),
         in_match = MAX(in_match, excluded.in_match)`
    ).run(bucket, active, inMatch);
    return true;
  }, false);

  const today = ratchetPeak(dateKey(), active);
  const allTime = ratchetPeak('all_time', active);

  // A new all-time concurrency high may cross a broadcast milestone.
  if (allTime) void checkConcurrentMilestones(active);

  return { bucket, active, newPeak: today || allTime };
}

/**
 * Concurrency curve for the dashboard chart.
 *
 * Bucketed to the hour beyond 24h so a 30-day request returns 720 points
 * instead of 43,200 — the chart can't render more than a few hundred usefully
 * and the payload would dominate the response.
 */
export function concurrencyCurve(hours = 24): { t: string; active: number; inMatch: number }[] {
  return safe(() => {
    const db = getDatabase();
    const hourly = hours > 24;
    const rows = db
      .prepare(
        hourly
          ? `SELECT substr(bucket, 1, 13) AS t,
                    MAX(active) AS active,
                    MAX(in_match) AS inMatch
             FROM concurrency_samples
             WHERE created_at >= datetime('now', ?)
             GROUP BY t ORDER BY t ASC`
          : `SELECT bucket AS t, active, in_match AS inMatch
             FROM concurrency_samples
             WHERE created_at >= datetime('now', ?)
             ORDER BY t ASC`
      )
      .all(`-${hours} hours`) as { t: string; active: number; inMatch: number }[];
    return rows;
  }, []);
}

/**
 * Drop raw samples past the retention window, keeping one hourly max per hour.
 *
 * Without this the table grows by 525,600 rows/year. With it, history stays
 * queryable forever at ~9,000 rows/year — the shape of the curve survives, the
 * per-minute noise doesn't, and nobody ever needed minute resolution on a
 * month-old Tuesday.
 */
export function pruneSamples(): number {
  return safe(() => {
    const db = getDatabase();
    const cutoff = `-${CONCURRENCY_RAW_RETENTION_DAYS} days`;

    const tx = db.transaction(() => {
      // Roll up: keep the max-active minute of each old hour, delete the rest.
      db.prepare(
        `DELETE FROM concurrency_samples
         WHERE created_at < datetime('now', ?)
           AND bucket NOT IN (
             SELECT bucket FROM (
               SELECT bucket, MAX(active) AS mx
               FROM concurrency_samples
               WHERE created_at < datetime('now', ?)
               GROUP BY substr(bucket, 1, 13)
             )
           )`
      ).run(cutoff, cutoff);
    });
    tx();

    const row = db
      .prepare('SELECT COUNT(*) AS n FROM concurrency_samples')
      .get() as { n: number };
    return row?.n ?? 0;
  }, 0);
}

// ---------------------------------------------------------------------------
// 2. ATTRIBUTION — where did this user come from?
// ---------------------------------------------------------------------------

/**
 * Record first-touch attribution for a brand-new user.
 *
 * INSERT OR IGNORE: attribution is first-touch by definition, so a second call
 * for the same user is a no-op rather than an overwrite. Last-touch would
 * credit `direct` to everyone who ever bookmarked the site and would make the
 * channel report useless for deciding where to spend attention.
 *
 * Called from the registration path. Never throws — a metrics failure must not
 * cost us a signup.
 */
export function recordAcquisition(input: {
  userId: string;
  channel?: string | null;
  campaign?: string | null;
  referrer?: string | null;
  landingPath?: string | null;
  countryCode?: string | null;
}): AcquisitionChannel {
  const channel = normalizeChannel(input.channel ?? input.referrer);
  safe(() => {
    const db = getDatabase();
    db.prepare(
      `INSERT INTO acquisition
         (user_id, channel, campaign, referrer, landing_path, country_code)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO NOTHING`
    ).run(
      input.userId,
      channel,
      input.campaign ?? null,
      // Truncated: a referrer URL can carry a query string we neither need nor
      // want to retain, and long URLs are a storage tax with no analytic value.
      input.referrer ? String(input.referrer).slice(0, 300) : null,
      input.landingPath ? String(input.landingPath).slice(0, 200) : null,
      input.countryCode ?? null
    );
    return true;
  }, false);

  // A signup may cross a total-users milestone worth announcing.
  void checkUserMilestones();

  return channel;
}

/**
 * Mark a user as "qualified" — they did something real, not just registered.
 *
 * This is the denominator that makes channel comparison honest. A Reddit post
 * that sends 500 registrations and 4 real users is a worse channel than one
 * that sends 40 registrations and 30 real users, and raw signup counts would
 * rank them backwards.
 *
 * Idempotent — only the first qualification stamps a time.
 */
export function qualifyUser(userId: string): boolean {
  return safe(() => {
    const db = getDatabase();
    const res = db
      .prepare(
        `UPDATE acquisition
         SET qualified = 1, qualified_at = datetime('now')
         WHERE user_id = ? AND qualified = 0`
      )
      .run(userId);
    return res.changes > 0;
  }, false);
}

/** Log an invite attempt — the "ask" half of the viral coefficient. */
export function recordInviteIntent(userId: string, destination: string): void {
  safe(() => {
    const db = getDatabase();
    db.prepare(
      `INSERT INTO invite_intents (id, user_id, destination) VALUES (?, ?, ?)`
    ).run(randomUUID(), userId, String(destination).slice(0, 40));
    return true;
  }, false);
}

// ---------------------------------------------------------------------------
// 3. THE NUMBERS — public pulse and owner snapshot
// ---------------------------------------------------------------------------

/**
 * The public social-proof payload for the landing page.
 *
 * Every number is real (see the honesty note in growth.ts). Cheap enough to
 * serve uncached at our scale — all four queries are covered by indexes — and
 * the route caches it for 10s anyway so a viral spike can't turn the landing
 * page into a DB load test.
 */
export function publicPulse(): PublicGrowthPulse {
  return safe(() => {
    const db = getDatabase();
    const totals = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM people) AS totalUsers,
           (SELECT COUNT(DISTINCT country_code) FROM people
             WHERE country_code IS NOT NULL AND country_code != '') AS countries,
           (SELECT COUNT(*) FROM people_matches
             WHERE created_at >= datetime('now','-1 day')) AS matchesToday`
      )
      .get() as { totalUsers: number; countries: number; matchesToday: number };

    return {
      activeNow: activeNow(),
      peakToday: getPeak(dateKey()),
      matchesToday: totals?.matchesToday ?? 0,
      totalUsers: totals?.totalUsers ?? 0,
      countries: totals?.countries ?? 0,
    };
  }, { activeNow: 0, peakToday: 0, matchesToday: 0, totalUsers: 0, countries: 0 });
}

/**
 * The viral coefficient, over a trailing window.
 *
 *   k = invitesPerUser × inviteConversion
 *
 * Trailing rather than all-time on purpose: all-time k is dominated by the
 * earliest cohorts and would keep reporting a healthy loop for months after the
 * share button broke. A 30-day window notices within days.
 *
 * The denominator is users who *could* have invited (everyone who existed
 * during the window), not everyone ever — otherwise k mechanically decays
 * toward zero as the user base grows, which would be an artifact, not a signal.
 */
export function viralCoefficient(): {
  k: number;
  invitesPerUser: number;
  inviteConversion: number;
} {
  return safe(() => {
    const db = getDatabase();
    const win = `-${VIRAL_WINDOW_DAYS} days`;

    const r = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM invite_intents
             WHERE created_at >= datetime('now', ?)) AS intents,
           (SELECT COUNT(*) FROM people
             WHERE created_at <= datetime('now')
               AND last_active_at >= datetime('now', ?)) AS activeUsers,
           (SELECT COUNT(*) FROM referral_events
             WHERE created_at >= datetime('now', ?)) AS arrivals,
           (SELECT COUNT(*) FROM referral_events
             WHERE created_at >= datetime('now', ?)
               AND status = 'qualified') AS qualified`
      )
      .get(win, win, win, win) as {
      intents: number;
      activeUsers: number;
      arrivals: number;
      qualified: number;
    };

    const invitesPerUser = r.activeUsers > 0 ? r.intents / r.activeUsers : 0;

    // Conversion is measured against arrivals rather than intents: an intent is
    // a click on "share", which may reach many people or none. Arrivals→
    // qualified is the honest close rate of the loop's second half.
    const inviteConversion = r.arrivals > 0 ? r.qualified / r.arrivals : 0;

    return {
      k: round(invitesPerUser * inviteConversion, 4),
      invitesPerUser: round(invitesPerUser, 4),
      inviteConversion: round(inviteConversion, 4),
    };
  }, { k: 0, invitesPerUser: 0, inviteConversion: 0 });
}

function round(n: number, places: number): number {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}

/**
 * Retention for a cohort: of users created `daysAgo` days ago, what fraction
 * were still active at least one day after signing up?
 *
 * Cohort-based rather than "active users / total users", which is the metric
 * that flatters every product that ever had a good week.
 */
function cohortRetention(daysAgo: number): number {
  return safe(() => {
    const db = getDatabase();
    const r = db
      .prepare(
        `SELECT
           COUNT(*) AS cohort,
           SUM(CASE WHEN julianday(last_active_at) - julianday(created_at) >= 1
                    THEN 1 ELSE 0 END) AS returned
         FROM people
         WHERE date(created_at) = date('now', ?)`
      )
      .get(`-${daysAgo} days`) as { cohort: number; returned: number };
    if (!r?.cohort) return 0;
    return round((r.returned ?? 0) / r.cohort, 4);
  }, 0);
}

/** The full owner-only growth snapshot, in one query pass. */
export function snapshot(): GrowthSnapshot {
  const viral = viralCoefficient();

  const base = safe(() => {
    const db = getDatabase();
    const r = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM people) AS totalUsers,
           (SELECT COUNT(*) FROM people
             WHERE date(created_at) = date('now')) AS signupsToday,
           (SELECT COUNT(*) FROM people
             WHERE date(created_at) = date('now','-1 day')) AS signupsYesterday,
           (SELECT COUNT(*) FROM people
             WHERE created_at >= datetime('now','-7 days')) AS signups7d,
           (SELECT COUNT(*) FROM people
             WHERE created_at >= datetime('now','-30 days')) AS signups30d,
           (SELECT COUNT(*) FROM people_matches
             WHERE created_at >= datetime('now','-1 day')) AS matchesToday,
           (SELECT COUNT(*) FROM people_matches
             WHERE created_at >= datetime('now','-7 days')) AS matches7d`
      )
      .get() as Record<string, number>;
    return r;
  }, {} as Record<string, number>);

  const byChannel = safe(() => {
    const db = getDatabase();
    return db
      .prepare(
        `SELECT channel,
                COUNT(*) AS signups,
                SUM(qualified) AS qualified
         FROM acquisition
         WHERE created_at >= datetime('now', ?)
         GROUP BY channel
         ORDER BY signups DESC`
      )
      .all(`-${VIRAL_WINDOW_DAYS} days`) as {
      channel: AcquisitionChannel;
      signups: number;
      qualified: number;
    }[];
  }, []);

  const totalUsers = base.totalUsers ?? 0;
  const today = base.signupsToday ?? 0;
  const yesterday = base.signupsYesterday ?? 0;
  const live = activeNow();

  return {
    activeNow: live,
    peakToday: getPeak(dateKey()),
    peakAllTime: getPeak('all_time'),
    totalUsers,
    signupsToday: today,
    signupsYesterday: yesterday,
    signups7d: base.signups7d ?? 0,
    signups30d: base.signups30d ?? 0,
    // Guarded: a zero-signup yesterday would make this Infinity and blow up
    // the dashboard's number formatting.
    signupGrowthRate: yesterday > 0 ? round(today / yesterday, 3) : today > 0 ? 1 : 0,
    matchesToday: base.matchesToday ?? 0,
    matches7d: base.matches7d ?? 0,
    viralK: viral.k,
    invitesPerUser: viral.invitesPerUser,
    inviteConversion: viral.inviteConversion,
    d1Retention: cohortRetention(1),
    d7Retention: cohortRetention(7),
    byChannel: byChannel.map((c) => ({ ...c, qualified: c.qualified ?? 0 })),
    nextUserMilestone: nextMilestone(totalUsers, USER_MILESTONES),
    nextConcurrentMilestone: nextMilestone(getPeak('all_time'), CONCURRENT_MILESTONES),
    computedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 4. MILESTONES — detect once, broadcast once
// ---------------------------------------------------------------------------

/**
 * Claim a milestone. Returns true only for the caller that actually crossed it.
 *
 * The UNIQUE index on (metric, threshold) makes this atomic: the loser of a
 * race gets `changes === 0` and stays silent. This is what guarantees a
 * milestone tweet fires exactly once even though the detector runs on every
 * signup and every concurrency sample.
 */
function claimMilestone(metric: string, threshold: number, value: number): boolean {
  return safe(() => {
    const db = getDatabase();
    const res = db
      .prepare(
        `INSERT INTO growth_milestones (id, metric, threshold, value_at_cross)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(metric, threshold) DO NOTHING`
      )
      .run(randomUUID(), metric, threshold, value);
    return res.changes > 0;
  }, false);
}

/**
 * Have we crossed a total-users milestone? If so, hand DirCoMedia one tweet.
 *
 * Checks the whole ladder rather than just the newest threshold so that a
 * bulk import or a period with metrics disabled still announces the highest
 * milestone reached (and silently marks the skipped ones as claimed, so we
 * never retro-spam five tweets at once).
 */
export async function checkUserMilestones(): Promise<number[]> {
  const total = safe(() => {
    const db = getDatabase();
    const r = db.prepare('SELECT COUNT(*) AS n FROM people').get() as { n: number };
    return r?.n ?? 0;
  }, 0);

  const crossed: number[] = [];
  for (const m of USER_MILESTONES) {
    if (total < m) break;
    if (claimMilestone('total_users', m, total)) crossed.push(m);
  }
  if (!crossed.length) return [];

  // Only announce the highest newly-crossed threshold. The lower ones are
  // marked claimed above, which suppresses the retro-spam without losing the
  // record that they happened.
  const top = crossed[crossed.length - 1];
  await emitGrowthBroadcast({
    metric: 'total_users',
    threshold: top,
    value: total,
  });
  return crossed;
}

/** Same, for the concurrency ladder — the number that actually matters. */
export async function checkConcurrentMilestones(current: number): Promise<number[]> {
  const crossed: number[] = [];
  for (const m of CONCURRENT_MILESTONES) {
    if (current < m) break;
    if (claimMilestone('peak_concurrent', m, current)) crossed.push(m);
  }
  if (!crossed.length) return [];

  const top = crossed[crossed.length - 1];
  await emitGrowthBroadcast({
    metric: 'peak_concurrent',
    threshold: top,
    value: current,
  });
  return crossed;
}
