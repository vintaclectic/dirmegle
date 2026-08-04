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

export type PlanId = 'free' | 'plus' | 'infinite';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  /** Price in USD cents, billed monthly. 0 = free. */
  priceCents: number;
  /** Yearly price in cents — two months free, the standard honest discount. */
  yearlyPriceCents: number;
  tagline: string;
  /** Human-readable feature list, rendered on the pricing surface. */
  features: string[];
}

/**
 * Three plans, not five. Every extra tier measurably decreases conversion by
 * splitting attention; three gives a clear anchor / target / whale lane.
 */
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
  plus: {
    id: 'plus',
    name: 'Plus',
    priceCents: 700,
    yearlyPriceCents: 7000,
    tagline: 'Choose who you meet. Keep who you liked.',
    features: [
      'Everything in Free',
      'Country & language filters',
      'Unlimited rewinds — go back to the person you just skipped',
      'Reconnect: send a request to anyone you matched with',
      'See who liked you',
      'Priority queue — matched ahead of free users',
      'No ads',
    ],
  },
  infinite: {
    id: 'infinite',
    name: 'Infinite',
    priceCents: 1900,
    yearlyPriceCents: 19000,
    tagline: 'The whole room, and everyone in it.',
    features: [
      'Everything in Plus',
      'Gender & interest filters',
      'Instant match — front of every queue',
      'Unlimited saved connections + private chat with them',
      'Profile spotlight (2x more likely to be seen)',
      'Group modes: duo, trio, party, arena',
      'Creator tools + payouts',
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ['free', 'plus', 'infinite'];

/** Numeric rank for "is this plan at least X?" checks. */
export const PLAN_RANK: Record<PlanId, number> = {
  free: 0,
  plus: 1,
  infinite: 2,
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

export const ENTITLEMENTS: Record<EntitlementKey, PlanId> = {
  filter_country: 'plus',
  filter_language: 'plus',
  unlimited_rewind: 'plus',
  reconnect: 'plus',
  see_who_liked: 'plus',
  priority_queue: 'plus',
  ad_free: 'plus',

  filter_gender: 'infinite',
  filter_interests: 'infinite',
  instant_match: 'infinite',
  unlimited_saves: 'infinite',
  private_chat: 'infinite',
  spotlight: 'infinite',
  group_modes: 'infinite',
  creator_payouts: 'infinite',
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
