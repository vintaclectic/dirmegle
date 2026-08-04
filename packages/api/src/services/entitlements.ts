/**
 * Entitlements service — the ONE authority on what a user is allowed to do.
 *
 * Every paid capability check in the product routes through `can()` here. The
 * frontend also knows the entitlement table (it ships in @dirmegle/shared) so
 * it can hide locked controls, but hiding is cosmetic: a user who forges a
 * request still hits this module and gets refused. Never gate on the client.
 *
 * Access rule: a subscription grants its plan while status is active/trialing
 * AND the period hasn't ended. If a billing webhook is ever missed, access
 * lapses on its own at period end instead of silently continuing forever.
 */

import { getDatabase, generateId } from '../db/index.js';
import type { DbSubscription, DbStreak, DbUsageCounter } from '../db/schema.js';
import {
  type PlanId,
  type EntitlementKey,
  planAllows,
  requiredPlanFor,
  FREE_LIMITS,
  PLANS,
} from '@dirmegle/shared';

/** UTC date key (YYYY-MM-DD) — the unit all daily allowances are counted in. */
export function todayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Resolve a user's live plan. Returns 'free' for users with no subscription
 * row, an expired period, or a non-paying status — the safe default.
 */
export function getPlan(userId: string): PlanId {
  const db = getDatabase();
  const row = db
    .prepare('SELECT * FROM subscriptions WHERE user_id = ?')
    .get(userId) as DbSubscription | undefined;

  if (!row) return 'free';
  if (row.status !== 'active' && row.status !== 'trialing') return 'free';

  // A missing period end on an active row means "no expiry known" (e.g. a
  // comped account); trust the status rather than locking the user out.
  if (row.current_period_end) {
    const endsAt = Date.parse(row.current_period_end);
    if (Number.isFinite(endsAt) && endsAt < Date.now()) return 'free';
  }

  return (row.plan in PLANS ? row.plan : 'free') as PlanId;
}

export interface AccessDecision {
  allowed: boolean;
  /** Populated when denied — drives the exact "Upgrade to Plus" copy. */
  requiredPlan?: PlanId;
  reason?: string;
}

/** The gate. Call this before performing any entitled action. */
export function can(userId: string, key: EntitlementKey): AccessDecision {
  const plan = getPlan(userId);
  if (planAllows(plan, key)) return { allowed: true };

  const required = requiredPlanFor(key);
  return {
    allowed: false,
    requiredPlan: required,
    reason: `Requires ${PLANS[required].name}`,
  };
}

// ── Daily allowances (free-tier metering) ─────────────────────────────────

/** Read today's counter for a metered action. */
export function getUsage(userId: string, kind: string): number {
  const db = getDatabase();
  const row = db
    .prepare('SELECT count FROM usage_counters WHERE user_id = ? AND date = ? AND kind = ?')
    .get(userId, todayKey(), kind) as Pick<DbUsageCounter, 'count'> | undefined;
  return row?.count ?? 0;
}

/** Increment today's counter, creating the row on first use. */
export function recordUsage(userId: string, kind: string, delta = 1): number {
  const db = getDatabase();
  db.prepare(
    `INSERT INTO usage_counters (user_id, date, kind, count)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, date, kind)
     DO UPDATE SET count = count + excluded.count`
  ).run(userId, todayKey(), kind, delta);
  return getUsage(userId, kind);
}

export interface AllowanceDecision extends AccessDecision {
  used: number;
  /** null = unlimited. */
  limit: number | null;
  remaining: number | null;
}

/**
 * Combined entitlement + allowance check for actions that are *limited* on
 * free rather than *absent* (rewind is the canonical case: everyone gets a
 * taste, paying users get it unlimited).
 */
export function checkAllowance(
  userId: string,
  key: EntitlementKey,
  kind: string,
  freeLimit: number
): AllowanceDecision {
  const unlimited = can(userId, key);
  const used = getUsage(userId, kind);

  if (unlimited.allowed) {
    return { allowed: true, used, limit: null, remaining: null };
  }

  const remaining = Math.max(0, freeLimit - used);
  if (remaining > 0) {
    return { allowed: true, used, limit: freeLimit, remaining };
  }

  return {
    allowed: false,
    used,
    limit: freeLimit,
    remaining: 0,
    requiredPlan: requiredPlanFor(key),
    reason: `Daily limit reached (${freeLimit}/day on Free)`,
  };
}

/** Rewind is the highest-converting hook, so it gets a named helper. */
export function checkRewind(userId: string): AllowanceDecision {
  return checkAllowance(userId, 'unlimited_rewind', 'rewind', FREE_LIMITS.rewindsPerDay);
}

// ── Subscription writes (called by billing webhooks) ──────────────────────

export interface UpsertSubscriptionInput {
  userId: string;
  plan: PlanId;
  status: string;
  interval?: string;
  provider?: string;
  providerCustomerId?: string | null;
  providerSubscriptionId?: string | null;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
}

/**
 * Idempotent upsert — billing webhooks retry, and a retried event must not
 * create a second subscription row or double-grant access.
 */
export function upsertSubscription(input: UpsertSubscriptionInput): DbSubscription {
  const db = getDatabase();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO subscriptions (
       id, user_id, plan, status, interval, provider,
       provider_customer_id, provider_subscription_id,
       current_period_end, cancel_at_period_end, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       plan = excluded.plan,
       status = excluded.status,
       interval = excluded.interval,
       provider = excluded.provider,
       provider_customer_id = COALESCE(excluded.provider_customer_id, subscriptions.provider_customer_id),
       provider_subscription_id = COALESCE(excluded.provider_subscription_id, subscriptions.provider_subscription_id),
       current_period_end = excluded.current_period_end,
       cancel_at_period_end = excluded.cancel_at_period_end,
       updated_at = excluded.updated_at`
  ).run(
    generateId(),
    input.userId,
    input.plan,
    input.status,
    input.interval ?? 'monthly',
    input.provider ?? 'stripe',
    input.providerCustomerId ?? null,
    input.providerSubscriptionId ?? null,
    input.currentPeriodEnd ?? null,
    input.cancelAtPeriodEnd ? 1 : 0,
    now,
    now
  );

  return db
    .prepare('SELECT * FROM subscriptions WHERE user_id = ?')
    .get(input.userId) as DbSubscription;
}

export function getSubscription(userId: string): DbSubscription | null {
  const db = getDatabase();
  return (
    (db
      .prepare('SELECT * FROM subscriptions WHERE user_id = ?')
      .get(userId) as DbSubscription | undefined) ?? null
  );
}

/**
 * Full entitlement snapshot for the client. One call on app load gives the UI
 * everything it needs to render locks and remaining counts without guessing.
 */
export function getEntitlementSnapshot(userId: string) {
  const plan = getPlan(userId);
  const sub = getSubscription(userId);
  const rewind = checkRewind(userId);

  return {
    plan,
    planName: PLANS[plan].name,
    status: sub?.status ?? 'none',
    currentPeriodEnd: sub?.current_period_end ?? null,
    cancelAtPeriodEnd: Boolean(sub?.cancel_at_period_end),
    limits: {
      rewind: { used: rewind.used, limit: rewind.limit, remaining: rewind.remaining },
      savedConnections: plan === 'free' ? FREE_LIMITS.savedConnections : null,
    },
  };
}

// ── Streaks ───────────────────────────────────────────────────────────────

export function getStreak(userId: string): DbStreak {
  const db = getDatabase();
  const row = db
    .prepare('SELECT * FROM streaks WHERE user_id = ?')
    .get(userId) as DbStreak | undefined;

  if (row) return row;

  return {
    user_id: userId,
    current_streak: 0,
    longest_streak: 0,
    last_claim_date: null,
    last_claim_at: null,
    total_days: 0,
  };
}
