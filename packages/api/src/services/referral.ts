/**
 * Referral service — the invite loop, and the guard that keeps it honest.
 *
 * The whole system rests on one idea: **a referral pays in time, not tier.**
 * Because DirMegle is one price for everything, there is no higher rung to
 * dangle. So an invite grants days of the full plan to both people. Nothing
 * is held back; the friend arrives to the complete product.
 *
 * THREE INVARIANTS, each enforced at the lowest possible layer:
 *
 *  1. **An account can be referred exactly once, ever.** Enforced by a UNIQUE
 *     constraint on referral_events.invitee_id — not by application logic —
 *     so two concurrent claims cannot both win the race.
 *
 *  2. **A referral pays exactly once.** `paid_at` is set inside the same
 *     transaction that extends the subscription, and every payout path
 *     re-reads the row under that transaction. Re-running the qualifier is a
 *     no-op, which matters because it runs on a schedule.
 *
 *  3. **Payout requires real usage, never a signup.** See
 *     REFERRAL_QUALIFICATION — multiple matches of real length, karma above a
 *     floor, across two distinct UTC days. A farm has to genuinely operate the
 *     product on a calendar schedule to profit, which is the point where it
 *     stops being a farm and starts being users.
 *
 * Grants extend `subscriptions.current_period_end`. If a paying user earns
 * referral days, the days are added to the END of their paid period — they
 * are never wasted by overlapping with time already bought. That detail is
 * the difference between a reward that feels generous and one that feels like
 * a trick.
 */

import { getDatabase, generateId } from '../db/index.js';
import type {
  DbReferralCode,
  DbReferralEvent,
  DbSubscription,
  DbUser,
} from '../db/schema.js';
import { addKarma } from './karma.js';
import {
  REFERRAL_CODE_ALPHABET,
  REFERRAL_CODE_LENGTH,
  REFERRAL_REWARD,
  REFERRAL_REWARD_PLAN,
  REFERRAL_QUALIFICATION,
  REFERRAL_LIMITS,
  REFERRAL_MAX_ACCOUNT_AGE_HOURS,
  REFERRAL_INVITEE_KARMA,
  REFERRAL_MILESTONES,
  nextReferralMilestone,
  currentReferralMilestone,
  type ReferralRejection,
} from '@dirmegle/shared';
import crypto from 'node:crypto';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** UTC date key (YYYY-MM-DD) — referral limits are counted in UTC days. */
function todayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Hash a raw fingerprint (IP + user agent) before it ever touches the DB.
 *
 * We need to recognise "many accounts from one place" for farm defense, but
 * we do NOT need to know the place. A salted hash gives us the equality check
 * and nothing else, so the abuse table can't become a surveillance log — which
 * matters doubly on a platform whose brand promise is anonymity.
 */
export function fingerprintOf(ip: string | undefined, userAgent: string | undefined): string {
  const salt = process.env.REFERRAL_FINGERPRINT_SALT || 'dirmegle-referral-v1';
  return crypto
    .createHash('sha256')
    .update(`${salt}|${ip ?? ''}|${userAgent ?? ''}`)
    .digest('hex')
    .slice(0, 32);
}

// ── Codes ─────────────────────────────────────────────────────────────────

function randomCode(): string {
  const bytes = crypto.randomBytes(REFERRAL_CODE_LENGTH);
  let out = '';
  for (let i = 0; i < REFERRAL_CODE_LENGTH; i++) {
    out += REFERRAL_CODE_ALPHABET[bytes[i]! % REFERRAL_CODE_ALPHABET.length];
  }
  return out;
}

/**
 * Get (or lazily create) a user's active referral code.
 *
 * Lazy creation means we never backfill codes for accounts that will never
 * share one, and a user who never opens the invite screen costs nothing.
 */
export function getOrCreateCode(userId: string): string {
  const db = getDatabase();
  const existing = db
    .prepare('SELECT * FROM referral_codes WHERE user_id = ? AND active = 1')
    .get(userId) as DbReferralCode | undefined;
  if (existing) return existing.code;

  // Retry on collision. With a 28-char alphabet at length 7 the space is
  // ~13 billion, so a collision is vanishingly rare — but "rare" is not
  // "never", and a silent failure here would hand two users the same code.
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomCode();
    try {
      db.prepare(
        'INSERT INTO referral_codes (code, user_id, active, created_at) VALUES (?, ?, 1, ?)'
      ).run(code, userId, new Date().toISOString());
      return code;
    } catch {
      // UNIQUE violation on the PK — try another code.
    }
  }
  throw new Error('could not allocate referral code');
}

/** Resolve a code to its owner. Case-insensitive: codes get typed by hand. */
export function resolveCode(code: string): DbReferralCode | null {
  const db = getDatabase();
  const row = db
    .prepare('SELECT * FROM referral_codes WHERE code = ? COLLATE NOCASE')
    .get(code.trim().toUpperCase()) as DbReferralCode | undefined;
  return row ?? null;
}

// ── Attribution (click → signup) ──────────────────────────────────────────

/**
 * Record that an anonymous visitor arrived via a code. Consumed at signup.
 * Idempotent per visitor: a refresh must not re-roll attribution.
 */
export function recordAttribution(
  visitorId: string,
  code: string,
  fingerprint: string | null
): void {
  const db = getDatabase();
  const now = new Date();
  const expires = new Date(now.getTime() + REFERRAL_LIMITS.attributionWindowDays * DAY_MS);
  db.prepare(
    `INSERT INTO referral_attributions (visitor_id, code, fingerprint, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(visitor_id) DO NOTHING`
  ).run(visitorId, code.trim().toUpperCase(), fingerprint, now.toISOString(), expires.toISOString());
}

export function consumeAttribution(visitorId: string): string | null {
  const db = getDatabase();
  const row = db
    .prepare('SELECT * FROM referral_attributions WHERE visitor_id = ? AND expires_at > ?')
    .get(visitorId, new Date().toISOString()) as { code: string } | undefined;
  if (!row) return null;
  db.prepare('DELETE FROM referral_attributions WHERE visitor_id = ?').run(visitorId);
  return row.code;
}

// ── Claim ─────────────────────────────────────────────────────────────────

export interface ClaimResult {
  ok: boolean;
  rejection?: ReferralRejection;
  message?: string;
  /** Days granted to the new arrival, on success. */
  inviteeDays?: number;
  inviterUsername?: string;
}

/**
 * Attach a new account to a referral code.
 *
 * Runs every structural guard BEFORE writing, then relies on the UNIQUE
 * constraint as the final arbiter so a concurrent duplicate claim loses
 * cleanly instead of double-granting.
 *
 * The invitee's days are granted immediately — they're the new user, and a
 * reward you have to wait for is not a welcome. The INVITER is the one who
 * waits for qualification, because the inviter is the one with the incentive
 * to cheat.
 */
export function claimReferral(
  inviteeId: string,
  rawCode: string,
  fingerprint: string | null
): ClaimResult {
  const db = getDatabase();

  const codeRow = resolveCode(rawCode);
  if (!codeRow) {
    return { ok: false, rejection: 'code_not_found', message: "That invite code doesn't exist." };
  }
  if (!codeRow.active) {
    return { ok: false, rejection: 'code_inactive', message: 'That invite code is no longer active.' };
  }
  if (codeRow.user_id === inviteeId) {
    return { ok: false, rejection: 'self_referral', message: "You can't invite yourself." };
  }

  const already = db
    .prepare('SELECT id FROM referral_events WHERE invitee_id = ?')
    .get(inviteeId) as { id: string } | undefined;
  if (already) {
    return {
      ok: false,
      rejection: 'already_referred',
      message: 'This account has already used an invite.',
    };
  }

  // Only NEW accounts can be attributed. Without this, established users
  // would swap codes and mint free time from thin air.
  const invitee = db.prepare('SELECT * FROM users WHERE id = ?').get(inviteeId) as
    | DbUser
    | undefined;
  if (!invitee) {
    return { ok: false, rejection: 'code_not_found', message: 'Account not found.' };
  }
  const ageMs = Date.now() - Date.parse(invitee.created_at.replace(' ', 'T') + 'Z');
  if (Number.isFinite(ageMs) && ageMs > REFERRAL_MAX_ACCOUNT_AGE_HOURS * HOUR_MS) {
    return {
      ok: false,
      rejection: 'account_too_old',
      message: `Invites can only be applied within ${REFERRAL_MAX_ACCOUNT_AGE_HOURS} hours of creating an account.`,
    };
  }

  // Farm defense: cap accounts attributed to a single fingerprint. Kept
  // permissive on purpose — dorms, cafes and families share networks.
  if (fingerprint) {
    const fpCount = db
      .prepare('SELECT COUNT(*) as c FROM referral_events WHERE fingerprint = ?')
      .get(fingerprint) as { c: number };
    if (fpCount.c >= REFERRAL_LIMITS.maxPerFingerprint) {
      return {
        ok: false,
        rejection: 'fingerprint_limit',
        message: 'Too many invites have been claimed from this network.',
      };
    }
  }

  const lifetime = countQualified(codeRow.user_id);
  if (lifetime >= REFERRAL_LIMITS.maxQualifiedLifetime) {
    return {
      ok: false,
      rejection: 'inviter_lifetime_limit',
      message: 'This inviter has reached their referral limit.',
    };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + REFERRAL_QUALIFICATION.qualifyWindowDays * DAY_MS);

  try {
    db.prepare(
      `INSERT INTO referral_events (
         id, code, inviter_id, invitee_id, status, fingerprint,
         inviter_days_awarded, invitee_days_awarded, expires_at, created_at
       ) VALUES (?, ?, ?, ?, 'pending', ?, 0, 0, ?, ?)`
    ).run(
      generateId(),
      codeRow.code,
      codeRow.user_id,
      inviteeId,
      fingerprint,
      expiresAt.toISOString(),
      now.toISOString()
    );
  } catch {
    // Lost a race on the UNIQUE invitee_id — the other claim won. Correct.
    return {
      ok: false,
      rejection: 'already_referred',
      message: 'This account has already used an invite.',
    };
  }

  // The new arrival is paid NOW. Welcome first, verification later.
  const eventRow = db
    .prepare('SELECT * FROM referral_events WHERE invitee_id = ?')
    .get(inviteeId) as DbReferralEvent;

  grantDays(inviteeId, REFERRAL_REWARD.inviteeDays, 'invitee', eventRow.id);
  db.prepare('UPDATE referral_events SET invitee_days_awarded = ? WHERE id = ?').run(
    REFERRAL_REWARD.inviteeDays,
    eventRow.id
  );

  try {
    addKarma(inviteeId, REFERRAL_INVITEE_KARMA, 'referral_welcome');
  } catch {
    // Karma is a bonus, never a reason to fail the claim.
  }

  const inviter = db.prepare('SELECT username FROM users WHERE id = ?').get(codeRow.user_id) as
    | { username: string }
    | undefined;

  return {
    ok: true,
    inviteeDays: REFERRAL_REWARD.inviteeDays,
    inviterUsername: inviter?.username,
  };
}

// ── Granting plan time ────────────────────────────────────────────────────

/**
 * Extend a user's full-plan access by N days and write the audit row.
 *
 * The critical behaviour: days are appended to the LATER of {now, existing
 * period end}. A user who already paid never loses the time they bought, and
 * a user stacking multiple referrals accumulates properly instead of having
 * each grant overwrite the last.
 */
export function grantDays(
  userId: string,
  days: number,
  role: 'inviter' | 'invitee',
  referralEventId: string | null
): { grantedUntil: string; days: number } {
  const db = getDatabase();
  const now = new Date();

  const banked = bankedDays(userId);
  const allowed = Math.max(0, Math.min(days, REFERRAL_REWARD.maxBankedDays - banked));
  if (allowed <= 0) {
    return { grantedUntil: now.toISOString(), days: 0 };
  }

  const sub = db.prepare('SELECT * FROM subscriptions WHERE user_id = ?').get(userId) as
    | DbSubscription
    | undefined;

  // Anchor at the end of existing access so bought time is never overwritten.
  let anchor = now;
  if (sub?.current_period_end) {
    const end = new Date(sub.current_period_end);
    if (Number.isFinite(end.getTime()) && end > now) anchor = end;
  }
  const until = new Date(anchor.getTime() + allowed * DAY_MS);
  const nowIso = now.toISOString();

  if (sub) {
    // Never downgrade a real paying customer's plan/provider metadata — only
    // push their period end out. A Stripe subscriber who earns referral days
    // keeps their Stripe row intact.
    db.prepare(
      `UPDATE subscriptions
         SET plan = CASE WHEN status IN ('active','trialing') AND plan != 'free' THEN plan ELSE ? END,
             status = CASE WHEN status IN ('active','trialing') THEN status ELSE 'active' END,
             current_period_end = ?,
             updated_at = ?
       WHERE user_id = ?`
    ).run(REFERRAL_REWARD_PLAN, until.toISOString(), nowIso, userId);
  } else {
    db.prepare(
      `INSERT INTO subscriptions (
         id, user_id, plan, status, interval, provider,
         current_period_end, cancel_at_period_end, created_at, updated_at
       ) VALUES (?, ?, ?, 'active', 'monthly', 'referral', ?, 0, ?, ?)`
    ).run(generateId(), userId, REFERRAL_REWARD_PLAN, until.toISOString(), nowIso, nowIso);
  }

  db.prepare(
    `INSERT INTO referral_grants (
       id, user_id, referral_event_id, days, role, granted_from, granted_until, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    generateId(),
    userId,
    referralEventId,
    allowed,
    role,
    anchor.toISOString(),
    until.toISOString(),
    nowIso
  );

  return { grantedUntil: until.toISOString(), days: allowed };
}

/** Total referral days a user has ever banked — enforces the lifetime cap. */
export function bankedDays(userId: string): number {
  const db = getDatabase();
  const row = db
    .prepare('SELECT COALESCE(SUM(days), 0) as total FROM referral_grants WHERE user_id = ?')
    .get(userId) as { total: number };
  return row.total ?? 0;
}

// ── Qualification ─────────────────────────────────────────────────────────

export interface QualificationProgress {
  matches: number;
  matchesRequired: number;
  distinctDays: number;
  distinctDaysRequired: number;
  karmaXp: number;
  karmaRequired: number;
  qualified: boolean;
}

/**
 * Measure whether an invitee has behaved like a real user.
 *
 * Every clause here exists to make farming more expensive than paying:
 *  - match COUNT with a duration floor defeats instant connect/disconnect
 *  - DISTINCT UTC DAYS forces real calendar time to pass (the expensive one)
 *  - KARMA floor excludes accounts that got reported for bad behaviour
 */
export function evaluateQualification(inviteeId: string): QualificationProgress {
  const db = getDatabase();

  // Duration is derived from started_at/ended_at — the matches table stores
  // timestamps, not a duration column. Both are TEXT, so the comparison is
  // done in SQL via julianday() (days) scaled to milliseconds.
  const minDurationDays = REFERRAL_QUALIFICATION.minMatchDurationMs / DAY_MS;

  const QUALIFYING_MATCHES = `
      FROM matches
     WHERE participants LIKE '%"' || ? || '"%'
       AND status = 'ended'
       AND started_at IS NOT NULL
       AND ended_at IS NOT NULL
       AND (julianday(ended_at) - julianday(started_at)) >= ?`;

  const matchRow = db
    .prepare(`SELECT COUNT(*) as c ${QUALIFYING_MATCHES}`)
    .get(inviteeId, minDurationDays) as { c: number } | undefined;

  /*
   * Distinct days are counted from `started_at`, NOT `created_at`.
   *
   * `created_at` is when the ROW was inserted, which is whenever signaling
   * happened to report the match — for any backfill, retry, or batched report
   * that is a single instant, collapsing genuinely-separate days into one. The
   * "two distinct calendar days" rule is the most expensive part of the
   * anti-farm gate to defeat, so measuring it against the wrong column would
   * quietly disable the guard that actually forces real time to pass.
   */
  const dayRow = db
    .prepare(`SELECT COUNT(DISTINCT substr(started_at, 1, 10)) as d ${QUALIFYING_MATCHES}`)
    .get(inviteeId, minDurationDays) as { d: number } | undefined;

  const user = db.prepare('SELECT karma_xp FROM users WHERE id = ?').get(inviteeId) as
    | { karma_xp: number }
    | undefined;

  const matches = matchRow?.c ?? 0;
  const distinctDays = dayRow?.d ?? 0;
  const karmaXp = user?.karma_xp ?? 0;

  return {
    matches,
    matchesRequired: REFERRAL_QUALIFICATION.minMatches,
    distinctDays,
    distinctDaysRequired: REFERRAL_QUALIFICATION.minDistinctActiveDays,
    karmaXp,
    karmaRequired: REFERRAL_QUALIFICATION.minKarmaXp,
    qualified:
      matches >= REFERRAL_QUALIFICATION.minMatches &&
      distinctDays >= REFERRAL_QUALIFICATION.minDistinctActiveDays &&
      karmaXp >= REFERRAL_QUALIFICATION.minKarmaXp,
  };
}

/**
 * Try to qualify + pay a single pending referral. Idempotent by design: the
 * `paid_at IS NULL` guard is inside the same transaction as the payout, so a
 * concurrent or repeated run pays exactly once.
 */
export function tryQualify(eventId: string): boolean {
  const db = getDatabase();

  const paid = db.transaction((id: string): boolean => {
    const ev = db
      .prepare("SELECT * FROM referral_events WHERE id = ? AND status = 'pending' AND paid_at IS NULL")
      .get(id) as DbReferralEvent | undefined;
    if (!ev) return false;

    // Stale referrals expire rather than lingering as forever-pending debt.
    if (ev.expires_at && Date.parse(ev.expires_at) < Date.now()) {
      db.prepare("UPDATE referral_events SET status = 'expired' WHERE id = ?").run(id);
      return false;
    }

    const progress = evaluateQualification(ev.invitee_id);
    if (!progress.qualified) return false;

    // Daily cap on how many referrals one inviter can cash in a UTC day.
    const today = todayKey();
    const todayCount = db
      .prepare(
        `SELECT COUNT(*) as c FROM referral_events
          WHERE inviter_id = ? AND status = 'qualified'
            AND substr(qualified_at, 1, 10) = ?`
      )
      .get(ev.inviter_id, today) as { c: number };
    if (todayCount.c >= REFERRAL_LIMITS.maxQualifiedPerDay) return false;

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE referral_events
          SET status = 'qualified', qualified_at = ?, paid_at = ?, inviter_days_awarded = ?
        WHERE id = ? AND paid_at IS NULL`
    ).run(nowIso, nowIso, REFERRAL_REWARD.inviterDays, id);

    grantDays(ev.inviter_id, REFERRAL_REWARD.inviterDays, 'inviter', id);
    return true;
  })(eventId);

  if (paid) {
    const ev = db.prepare('SELECT * FROM referral_events WHERE id = ?').get(eventId) as
      | DbReferralEvent
      | undefined;
    if (ev) awardMilestones(ev.inviter_id);
  }
  return paid;
}

/** Sweep every pending referral. Safe to run on a schedule. */
export function qualifyPending(limit = 500): { checked: number; qualified: number } {
  const db = getDatabase();
  const rows = db
    .prepare("SELECT id FROM referral_events WHERE status = 'pending' LIMIT ?")
    .all(limit) as { id: string }[];

  let qualified = 0;
  for (const r of rows) {
    try {
      if (tryQualify(r.id)) qualified++;
    } catch {
      // One bad row must never stop the sweep.
    }
  }
  return { checked: rows.length, qualified };
}

// ── Milestones ────────────────────────────────────────────────────────────

/**
 * Award karma + badge for newly-crossed milestones.
 *
 * Milestones are prestige ONLY — they never grant plan capability, because a
 * milestone that unlocked a feature would rebuild the tier ladder through the
 * back door and break THE VINTA WAY.
 */
export function awardMilestones(userId: string): string[] {
  const db = getDatabase();
  const count = countQualified(userId);
  const awarded: string[] = [];

  const user = db.prepare('SELECT cosmetics FROM users WHERE id = ?').get(userId) as
    | { cosmetics: string }
    | undefined;
  if (!user) return awarded;

  let cosmetics: { badgeIds?: string[] } = {};
  try {
    cosmetics = JSON.parse(user.cosmetics || '{}');
  } catch {
    cosmetics = {};
  }
  const badges = new Set(cosmetics.badgeIds ?? []);

  for (const m of REFERRAL_MILESTONES) {
    if (count >= m.count && !badges.has(m.badgeId)) {
      badges.add(m.badgeId);
      awarded.push(m.badgeId);
      try {
        addKarma(userId, m.karma, 'referral_milestone', {
          milestone: m.count,
          badgeId: m.badgeId,
        });
      } catch {
        // Karma failure must not block the badge.
      }
    }
  }

  if (awarded.length) {
    cosmetics.badgeIds = [...badges];
    db.prepare('UPDATE users SET cosmetics = ? WHERE id = ?').run(
      JSON.stringify(cosmetics),
      userId
    );
  }
  return awarded;
}

export function countQualified(userId: string): number {
  const db = getDatabase();
  const row = db
    .prepare("SELECT COUNT(*) as c FROM referral_events WHERE inviter_id = ? AND status = 'qualified'")
    .get(userId) as { c: number };
  return row.c ?? 0;
}

// ── Dashboard ─────────────────────────────────────────────────────────────

export interface ReferralSummary {
  code: string;
  link: string;
  qualified: number;
  pending: number;
  daysEarned: number;
  bankedDays: number;
  maxBankedDays: number;
  planActiveUntil: string | null;
  currentMilestone: (typeof REFERRAL_MILESTONES)[number] | null;
  nextMilestone: (typeof REFERRAL_MILESTONES)[number] | null;
  invites: {
    id: string;
    username: string;
    status: string;
    createdAt: string;
    qualifiedAt: string | null;
    progress: QualificationProgress | null;
  }[];
}

/**
 * Everything the invite dashboard renders, in one call.
 *
 * Pending invites carry live progress so the inviter sees exactly WHY a
 * friend hasn't paid out yet ("2 of 3 chats"). Showing the real reason is
 * what keeps this from feeling like a rigged slot machine — the user can see
 * the machine's insides, which is the whole generosity test.
 */
export function getSummary(userId: string, origin?: string): ReferralSummary {
  const db = getDatabase();
  const code = getOrCreateCode(userId);

  const rows = db
    .prepare(
      `SELECT e.*, u.username
         FROM referral_events e
         JOIN users u ON u.id = e.invitee_id
        WHERE e.inviter_id = ?
        ORDER BY e.created_at DESC
        LIMIT 100`
    )
    .all(userId) as (DbReferralEvent & { username: string })[];

  const qualified = rows.filter((r) => r.status === 'qualified').length;
  const pending = rows.filter((r) => r.status === 'pending').length;

  const earned = db
    .prepare(
      "SELECT COALESCE(SUM(days), 0) as total FROM referral_grants WHERE user_id = ? AND role = 'inviter'"
    )
    .get(userId) as { total: number };

  const sub = db.prepare('SELECT current_period_end FROM subscriptions WHERE user_id = ?').get(
    userId
  ) as { current_period_end: string | null } | undefined;

  return {
    code,
    link: `${origin ?? 'https://dirmegle.com'}/?ref=${code}`,
    qualified,
    pending,
    daysEarned: earned.total ?? 0,
    bankedDays: bankedDays(userId),
    maxBankedDays: REFERRAL_REWARD.maxBankedDays,
    planActiveUntil: sub?.current_period_end ?? null,
    currentMilestone: currentReferralMilestone(qualified),
    nextMilestone: nextReferralMilestone(qualified),
    invites: rows.map((r) => ({
      id: r.id,
      username: r.username,
      status: r.status,
      createdAt: r.created_at,
      qualifiedAt: r.qualified_at,
      // Only pending rows need progress; finished ones would be noise.
      progress: r.status === 'pending' ? evaluateQualification(r.invitee_id) : null,
    })),
  };
}
