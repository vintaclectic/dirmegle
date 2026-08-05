/**
 * Monetization & retention constants.
 *
 * THE LOAD-BEARING RULE: plans are a SEPARATE axis from karma tiers.
 *
 * Karma tiers (newbie → legend) are *earned* and can never be bought — that
 * ladder is the honest status game and selling it would make every badge
 * meaningless. Plans sell **reach, control, and memory**: who you meet, how
 * you filter, and keeping the people you liked. A paying newbie still has to
 * earn `legend`; a free legend keeps every badge they earned.
 *
 * This split is what makes the revenue non-predatory: nobody can pay to look
 * like they showed up when they didn't.
 */

import type { UserTier } from '../types/karma.js';

/**
 * THE VINTA WAY (Lord Vinta directive 2026-08-05): ONE price, NO tier gates.
 * $7.77/mo or $70/yr buys *everything*, forever, across every DirCo product —
 * the same offer Vintinuum makes. There is no Plus-vs-Infinite ladder to climb
 * and no feature held back for a higher rung, because a menu of tiers teaches
 * users that the thing they just bought is still missing something. One price,
 * everything, best-retail god-tier value.
 *
 * `plus` and `infinite` are retained ONLY as deprecated aliases so any
 * subscription row written before this change still resolves to full access
 * instead of silently dropping a paying user to free. Nothing sells them.
 */
export type PlanId = 'free' | 'infinite' | 'plus';

/** The single promoted paid plan. Use this constant, never a literal. */
export const PAID_PLAN: PlanId = 'infinite';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  /** Price in USD cents, billed monthly. 0 = free. */
  priceCents: number;
  /** Yearly price in cents — ~10 months for 12, the honest annual discount. */
  yearlyPriceCents: number;
  tagline: string;
  /** Human-readable feature list, rendered on the pricing surface. */
  features: string[];
  /** Deprecated plans still grant access but are never offered for sale. */
  deprecated?: boolean;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    priceCents: 0,
    yearlyPriceCents: 0,
    tagline: 'Meet the world. Never wait alone.',
    features: [
      'Unlimited solo matching',
      'Never wait alone — a host greets you if the queue is empty',
      'Earn karma, tiers, and badges (all of them, forever)',
      '3 rewinds per day',
      'Worldwide matching',
    ],
  },
  infinite: {
    id: 'infinite',
    name: 'DirMegle',
    priceCents: 777,
    yearlyPriceCents: 7000,
    tagline: 'Everything. One price. No tiers, ever.',
    features: [
      'Every filter — country, language, gender, interests',
      'Unlimited rewinds — go back to anyone you skipped',
      'Reconnect with anyone you matched with',
      'See who liked you',
      'Instant match — front of every queue',
      'Unlimited saved connections + private chat',
      'Profile spotlight',
      'Group modes: duo, trio, party, arena',
      'Creator tools + payouts',
      'No ads, ever',
    ],
  },
  // ── Deprecated (2026-08-05). Never sold; kept so legacy rows keep access. ──
  plus: {
    id: 'plus',
    name: 'Plus (legacy)',
    priceCents: 777,
    yearlyPriceCents: 7000,
    tagline: 'Everything. One price. No tiers, ever.',
    features: ['Full access — migrated to the single DirMegle plan'],
    deprecated: true,
  },
};

/** What the pricing surface renders: free, then the one paid plan. */
export const PLAN_ORDER: PlanId[] = ['free', PAID_PLAN];

/**
 * Numeric rank for "is this plan at least X?" checks. Legacy `plus` ranks
 * EQUAL to the paid plan so a grandfathered subscriber is never denied a
 * capability they are, under the one-price model, entitled to.
 */
export const PLAN_RANK: Record<PlanId, number> = {
  free: 0,
  plus: 1,
  infinite: 1,
};

/**
 * Entitlements are checked by KEY, never by comparing plan strings inline.
 * One table means a plan change is a one-line edit and the backend can never
 * drift from what the UI advertises.
 */
export type EntitlementKey =
  | 'filter_country'
  | 'filter_language'
  | 'filter_gender'
  | 'filter_interests'
  | 'unlimited_rewind'
  | 'reconnect'
  | 'see_who_liked'
  | 'priority_queue'
  | 'instant_match'
  | 'unlimited_saves'
  | 'private_chat'
  | 'spotlight'
  | 'group_modes'
  | 'creator_payouts'
  | 'ad_free';

/**
 * Under the one-price model every paid capability requires the SAME plan.
 * The table is kept (rather than collapsed to a boolean) because it stays the
 * single place a capability's requirement is declared — if Vinta ever adds a
 * second lane, it changes here and nowhere else.
 */
export const ENTITLEMENTS: Record<EntitlementKey, PlanId> = {
  filter_country: PAID_PLAN,
  filter_language: PAID_PLAN,
  unlimited_rewind: PAID_PLAN,
  reconnect: PAID_PLAN,
  see_who_liked: PAID_PLAN,
  priority_queue: PAID_PLAN,
  ad_free: PAID_PLAN,
  filter_gender: PAID_PLAN,
  filter_interests: PAID_PLAN,
  instant_match: PAID_PLAN,
  unlimited_saves: PAID_PLAN,
  private_chat: PAID_PLAN,
  spotlight: PAID_PLAN,
  group_modes: PAID_PLAN,
  creator_payouts: PAID_PLAN,
};

/** The single authority on "can this plan do this?" — used by API + UI alike. */
export function planAllows(plan: PlanId, key: EntitlementKey): boolean {
  const required = ENTITLEMENTS[key];
  return PLAN_RANK[plan] >= PLAN_RANK[required];
}

/** The cheapest plan that unlocks a capability — drives "Upgrade to X" copy. */
export function requiredPlanFor(key: EntitlementKey): PlanId {
  return ENTITLEMENTS[key];
}

/**
 * Free-tier daily allowances. These are *generous* on purpose: the limit
 * exists to teach the feature's value, not to extort. A user who never hits
 * the cap should still feel the product is complete.
 */
export const FREE_LIMITS = {
  /** Rewinds per day — enough to feel the feature, few enough to want more. */
  rewindsPerDay: 3,
  /** Saved connections a free user can hold. */
  savedConnections: 5,
  /** Reconnect requests per day (0 = Plus-only). */
  reconnectsPerDay: 0,
} as const;

// ── Retention: streaks ────────────────────────────────────────────────────

/**
 * Daily streaks reward *showing up*, never spending. The reward curve is
 * front-loaded so a new user feels momentum in week one, then plateaus — an
 * ever-escalating curve turns a streak into an obligation, which is how
 * streak mechanics become resented.
 */
export const STREAK_REWARDS: { day: number; xp: number; label: string }[] = [
  { day: 1, xp: 100, label: 'Day one' },
  { day: 2, xp: 150, label: 'Back again' },
  { day: 3, xp: 250, label: 'Three days' },
  { day: 5, xp: 400, label: 'Five days' },
  { day: 7, xp: 700, label: 'A full week' },
  { day: 14, xp: 1200, label: 'Two weeks' },
  { day: 30, xp: 2500, label: 'A month' },
];

/**
 * Grace period before a streak breaks. A user who misses by a few hours keeps
 * their streak — punishing a timezone or a bad night is how you lose someone
 * permanently over a number.
 */
export const STREAK_GRACE_HOURS = 6;

/** XP awarded per streak day past the last defined milestone. */
export const STREAK_XP_BEYOND_MILESTONES = 300;

export function streakRewardFor(day: number): number {
  let reward = STREAK_XP_BEYOND_MILESTONES;
  for (const milestone of STREAK_REWARDS) {
    if (milestone.day === day) return milestone.xp;
  }
  return reward;
}

// ── Retention: the reconnect loop ─────────────────────────────────────────

/**
 * The deepest retention mechanic in the product: a match that ends is not
 * gone. Both people can mark "I'd talk to them again"; a mutual mark creates
 * a saved connection. This is the open loop — you come back because a
 * *person* might be waiting, not because a streak counter demands it.
 */
export const RECONNECT = {
  /** How long a one-sided "liked" signal stays live waiting for reciprocity. */
  likeTtlHours: 72,
  /** Minimum match duration before a like counts (blocks drive-by spam). */
  minMatchMsForLike: 20_000,
} as const;

/** Karma reasons introduced by the retention layer. */
export const RETENTION_KARMA = {
  mutual_connection: 150,
  streak_day: 0, // resolved dynamically via streakRewardFor()
  reconnect_accepted: 75,
} as const;

/**
 * Karma tiers still gate *earned* cosmetic prestige. This helper keeps the
 * two axes explicitly separate at the type level so no future code
 * accidentally gates a paid feature on karma or vice-versa.
 */
export interface Entitlements {
  plan: PlanId;
  karmaTier: UserTier;
}
