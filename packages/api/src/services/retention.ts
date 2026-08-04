/**
 * Retention service — streaks and the reconnect loop.
 *
 * These are the two mechanics that make someone come back tomorrow, and they
 * are deliberately built on *people and attendance*, not on spending:
 *
 *   - Streaks reward showing up. Grace periods mean a missed night doesn't
 *     punish you, because a streak that feels like a debt is a streak people
 *     quit over.
 *   - Connections are the deep loop: a match that ended isn't gone. Both
 *     sides mark "I'd talk to them again"; mutual marks create a connection.
 *     You return because a *person* might be there, which is the only
 *     retention hook that survives contact with a real user's judgement.
 *
 * Neither mechanic is purchasable. Plans sell reach and memory capacity —
 * never the streak, never the karma.
 */

import { getDatabase, generateId } from '../db/index.js';
import type { DbStreak, DbConnection, DbConnectionLike } from '../db/schema.js';
import { addKarma } from './karma.js';
import { getPlan } from './entitlements.js';
import {
  STREAK_GRACE_HOURS,
  STREAK_REWARDS,
  RECONNECT,
  RETENTION_KARMA,
  FREE_LIMITS,
  streakRewardFor,
  planAllows,
} from '@dirmegle/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC date key (YYYY-MM-DD). Streak days are UTC so the rules are global. */
function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysBetween(fromKey: string, toKey: string): number {
  const from = Date.parse(`${fromKey}T00:00:00Z`);
  const to = Date.parse(`${toKey}T00:00:00Z`);
  return Math.round((to - from) / DAY_MS);
}

export interface StreakClaimResult {
  /** False when the user already claimed today — the call is idempotent. */
  claimed: boolean;
  currentStreak: number;
  longestStreak: number;
  totalDays: number;
  xpAwarded: number;
  /** True when this claim continued a streak that grace saved from breaking. */
  savedByGrace: boolean;
  /** The next milestone, so the UI can show "3 more days to a full week". */
  nextMilestone: { day: number; xp: number; label: string } | null;
}

/**
 * Claim today's streak. Call on first meaningful activity of the day (a
 * completed match), NOT merely on page load — a streak should mean "you
 * showed up and talked to someone", otherwise it's just an attendance bot.
 */
export function claimDailyStreak(userId: string, now: Date = new Date()): StreakClaimResult {
  const db = getDatabase();
  const today = dateKey(now);

  const existing = db
    .prepare('SELECT * FROM streaks WHERE user_id = ?')
    .get(userId) as DbStreak | undefined;

  // Already claimed today — return current state unchanged.
  if (existing?.last_claim_date === today) {
    return {
      claimed: false,
      currentStreak: existing.current_streak,
      longestStreak: existing.longest_streak,
      totalDays: existing.total_days,
      xpAwarded: 0,
      savedByGrace: false,
      nextMilestone: nextMilestoneAfter(existing.current_streak),
    };
  }

  let streak = 1;
  let savedByGrace = false;

  if (existing?.last_claim_date) {
    const gap = daysBetween(existing.last_claim_date, today);

    if (gap === 1) {
      // Consecutive day — the normal continuation.
      streak = existing.current_streak + 1;
    } else if (gap === 2 && existing.last_claim_at) {
      // Missed a calendar day, but grace may still save it: if the last claim
      // was late enough that they're within STREAK_GRACE_HOURS of the missed
      // day's end, treat the streak as intact. This forgives timezone drift
      // and one bad night, which is where streaks usually die unfairly.
      const hoursSince = (now.getTime() - Date.parse(existing.last_claim_at)) / (60 * 60 * 1000);
      if (hoursSince <= 24 + STREAK_GRACE_HOURS) {
        streak = existing.current_streak + 1;
        savedByGrace = true;
      }
    }
    // gap > 2 (or grace expired) leaves streak at 1 — a fresh start.
  }

  const longest = Math.max(streak, existing?.longest_streak ?? 0);
  const totalDays = (existing?.total_days ?? 0) + 1;
  const xp = streakRewardFor(streak);

  db.prepare(
    `INSERT INTO streaks (user_id, current_streak, longest_streak, last_claim_date, last_claim_at, total_days)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       current_streak = excluded.current_streak,
       longest_streak = excluded.longest_streak,
       last_claim_date = excluded.last_claim_date,
       last_claim_at = excluded.last_claim_at,
       total_days = excluded.total_days`
  ).run(userId, streak, longest, today, now.toISOString(), totalDays);

  addKarma(userId, xp, 'streak_day', { streak, savedByGrace });

  return {
    claimed: true,
    currentStreak: streak,
    longestStreak: longest,
    totalDays,
    xpAwarded: xp,
    savedByGrace,
    nextMilestone: nextMilestoneAfter(streak),
  };
}

function nextMilestoneAfter(streak: number): { day: number; xp: number; label: string } | null {
  return STREAK_REWARDS.find((m) => m.day > streak) ?? null;
}

// ── The reconnect loop ────────────────────────────────────────────────────

/** Pair key helper — connections are stored with ids sorted so (a,b) == (b,a). */
function sortPair(x: string, y: string): [string, string] {
  return x < y ? [x, y] : [y, x];
}

export interface LikeResult {
  /** True when the other side had already liked back — a connection formed. */
  mutual: boolean;
  connectionId?: string;
  /** Karma granted to this user for the mutual connection (0 if one-sided). */
  xpAwarded: number;
  /** Set when the like was refused (e.g. the free save limit is full). */
  error?: string;
  requiredPlan?: string;
}

/**
 * Mark "I'd talk to them again" after a match.
 *
 * If the other person already marked you, a connection forms immediately and
 * both sides get karma + a notification. Otherwise the like sits for
 * RECONNECT.likeTtlHours waiting for reciprocity, then expires quietly — a
 * stale like should never surprise someone with a connection weeks later.
 */
export function likeConnection(
  fromUserId: string,
  toUserId: string,
  matchId: string | null,
  matchDurationMs: number,
  now: Date = new Date()
): LikeResult {
  if (fromUserId === toUserId) {
    return { mutual: false, xpAwarded: 0, error: 'Cannot connect with yourself' };
  }

  // Spam guard: a drive-by "like" after a two-second look isn't a signal.
  if (matchDurationMs < RECONNECT.minMatchMsForLike) {
    return {
      mutual: false,
      xpAwarded: 0,
      error: 'Talk a little longer before saving a connection',
    };
  }

  const db = getDatabase();

  // Free users hold a limited roster; the cap is on *saved connections*, not
  // on liking — a free user can always signal interest, they just may need to
  // free a slot (or upgrade) to keep the result.
  const plan = getPlan(fromUserId);
  if (!planAllows(plan, 'unlimited_saves')) {
    const count = countConnections(fromUserId);
    if (count >= FREE_LIMITS.savedConnections) {
      return {
        mutual: false,
        xpAwarded: 0,
        error: `Free accounts keep ${FREE_LIMITS.savedConnections} connections. Remove one or upgrade to keep more.`,
        requiredPlan: 'infinite',
      };
    }
  }

  const expiresAt = new Date(now.getTime() + RECONNECT.likeTtlHours * 60 * 60 * 1000);

  // Record our like (idempotent — re-liking just refreshes the expiry).
  db.prepare(
    `INSERT INTO connection_likes (id, from_user_id, to_user_id, match_id, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(from_user_id, to_user_id) DO UPDATE SET
       expires_at = excluded.expires_at,
       match_id = excluded.match_id`
  ).run(generateId(), fromUserId, toUserId, matchId, expiresAt.toISOString(), now.toISOString());

  // Did they already like us, and is that like still live?
  const reciprocal = db
    .prepare(
      `SELECT * FROM connection_likes
       WHERE from_user_id = ? AND to_user_id = ? AND expires_at > ?`
    )
    .get(toUserId, fromUserId, now.toISOString()) as DbConnectionLike | undefined;

  if (!reciprocal) {
    return { mutual: false, xpAwarded: 0 };
  }

  // Mutual — form the connection and clear both likes.
  const [a, b] = sortPair(fromUserId, toUserId);
  const connectionId = generateId();

  db.prepare(
    `INSERT INTO connections (id, user_a_id, user_b_id, last_match_id, match_count, created_at, last_interacted_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(user_a_id, user_b_id) DO UPDATE SET
       match_count = match_count + 1,
       last_match_id = excluded.last_match_id,
       last_interacted_at = excluded.last_interacted_at`
  ).run(connectionId, a, b, matchId, now.toISOString(), now.toISOString());

  db.prepare(
    `DELETE FROM connection_likes
     WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)`
  ).run(fromUserId, toUserId, toUserId, fromUserId);

  // Both sides earn it — the connection took two people.
  addKarma(fromUserId, RETENTION_KARMA.mutual_connection, 'mutual_connection', { with: toUserId });
  addKarma(toUserId, RETENTION_KARMA.mutual_connection, 'mutual_connection', { with: fromUserId });

  const row = db
    .prepare('SELECT id FROM connections WHERE user_a_id = ? AND user_b_id = ?')
    .get(a, b) as Pick<DbConnection, 'id'> | undefined;

  return {
    mutual: true,
    connectionId: row?.id ?? connectionId,
    xpAwarded: RETENTION_KARMA.mutual_connection,
  };
}

export function countConnections(userId: string): number {
  const db = getDatabase();
  const row = db
    .prepare('SELECT COUNT(*) AS n FROM connections WHERE user_a_id = ? OR user_b_id = ?')
    .get(userId, userId) as { n: number };
  return row.n;
}

export interface ConnectionSummary {
  id: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  tier: string;
  matchCount: number;
  lastInteractedAt: string;
  createdAt: string;
}

/** A user's saved connections, most recently interacted first. */
export function listConnections(userId: string, limit = 50): ConnectionSummary[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT c.id, c.user_a_id, c.user_b_id, c.match_count, c.last_interacted_at, c.created_at,
              u.id AS other_id, u.username, u.avatar_url, u.tier
       FROM connections c
       JOIN users u
         ON u.id = CASE WHEN c.user_a_id = ? THEN c.user_b_id ELSE c.user_a_id END
       WHERE c.user_a_id = ? OR c.user_b_id = ?
       ORDER BY c.last_interacted_at DESC
       LIMIT ?`
    )
    .all(userId, userId, userId, limit) as Array<{
    id: string;
    match_count: number;
    last_interacted_at: string;
    created_at: string;
    other_id: string;
    username: string;
    avatar_url: string | null;
    tier: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    userId: r.other_id,
    username: r.username,
    avatarUrl: r.avatar_url,
    tier: r.tier,
    matchCount: r.match_count,
    lastInteractedAt: r.last_interacted_at,
    createdAt: r.created_at,
  }));
}

export function removeConnection(userId: string, otherUserId: string): boolean {
  const db = getDatabase();
  const [a, b] = sortPair(userId, otherUserId);
  const result = db
    .prepare('DELETE FROM connections WHERE user_a_id = ? AND user_b_id = ?')
    .run(a, b);
  return result.changes > 0;
}

/**
 * How many people have liked you and are waiting on reciprocity.
 *
 * Free users see the COUNT ("3 people want to reconnect") but not the names —
 * this is the single highest-intent upgrade moment in the product, and it's
 * honest: the number is real, and paying reveals something that genuinely
 * exists rather than manufacturing false scarcity.
 */
export function countPendingLikes(userId: string, now: Date = new Date()): number {
  const db = getDatabase();
  const row = db
    .prepare(
      'SELECT COUNT(*) AS n FROM connection_likes WHERE to_user_id = ? AND expires_at > ?'
    )
    .get(userId, now.toISOString()) as { n: number };
  return row.n;
}

export interface PendingLike {
  userId: string;
  username: string;
  avatarUrl: string | null;
  tier: string;
  createdAt: string;
}

/** The names behind countPendingLikes — gated on the `see_who_liked` entitlement. */
export function listPendingLikes(userId: string, now: Date = new Date()): PendingLike[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.avatar_url, u.tier, l.created_at
       FROM connection_likes l
       JOIN users u ON u.id = l.from_user_id
       WHERE l.to_user_id = ? AND l.expires_at > ?
       ORDER BY l.created_at DESC`
    )
    .all(userId, now.toISOString()) as Array<{
    id: string;
    username: string;
    avatar_url: string | null;
    tier: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    userId: r.id,
    username: r.username,
    avatarUrl: r.avatar_url,
    tier: r.tier,
    createdAt: r.created_at,
  }));
}

/** Housekeeping — drop expired likes. Safe to run on an interval. */
export function pruneExpiredLikes(now: Date = new Date()): number {
  const db = getDatabase();
  return db
    .prepare('DELETE FROM connection_likes WHERE expires_at <= ?')
    .run(now.toISOString()).changes;
}
