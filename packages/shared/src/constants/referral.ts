/**
 * Referral constants — the invite loop.
 *
 * THE LOAD-BEARING RULE: a referral pays in **TIME**, never in tier.
 *
 * DirMegle sells one price for everything (see monetization.ts, THE VINTA
 * WAY). That makes the usual referral reward — "unlock a higher tier" —
 * structurally impossible here, and that's a feature, not a limitation. There
 * is no ladder to bribe someone up. So an invite grants *days of the full
 * plan*: the referrer and their friend both get real, unrestricted access for
 * a while. Nothing is held back, nothing is a teaser rung.
 *
 * Why this is the generous kind of hook (Retention Doctrine test 1): if a
 * user saw exactly how this works, they'd thank us. They invited a friend,
 * both got the whole product free for a stretch, and the friend arrived to a
 * platform that was already good. No dark pattern survives that inspection.
 *
 * Why it can't be farmed (test 6): the reward fires on **qualified activity**,
 * never on raw signup. A referral that never becomes a real user pays nothing,
 * which removes the entire incentive to mass-create accounts.
 */

import type { PlanId } from './monetization.js';

/** The plan a referral reward grants. Always the full product — never a rung. */
export const REFERRAL_REWARD_PLAN: PlanId = 'infinite';

/**
 * Referral codes are short, unambiguous, and shoutable — someone should be
 * able to say theirs out loud on a stream without spelling it twice.
 *
 * The alphabet deliberately omits 0/O/1/I/L to kill transcription errors, and
 * omits vowels to make accidentally-generated real words (including slurs)
 * effectively impossible on a platform where the code is displayed publicly.
 */
export const REFERRAL_CODE_ALPHABET = '23456789BCDFGHJKMNPQRSTVWXYZ';
export const REFERRAL_CODE_LENGTH = 7;

/**
 * How the reward scales. Both sides get time, but the *referrer* is the one
 * doing the work of bringing someone in, so they get the larger grant.
 */
export const REFERRAL_REWARD = {
  /** Days of the full plan the inviter earns per qualified friend. */
  inviterDays: 7,
  /** Days the new arrival starts with — a real taste, not a countdown trap. */
  inviteeDays: 14,
  /**
   * Hard ceiling on days a single account can bank from referrals.
   * A year of free access is an extraordinarily generous cap AND the point
   * past which farming becomes more profitable than paying. Both matter.
   */
  maxBankedDays: 365,
} as const;

/**
 * QUALIFICATION — what makes a referral real.
 *
 * This is the entire abuse defense. A referred account pays out only after it
 * behaves like a person: it stuck around across two distinct days, actually
 * met people, and earned karma from those encounters. A scripted account farm
 * would have to genuinely use the product on a schedule to profit, at which
 * point it is indistinguishable from real usage and is no longer a problem.
 */
export const REFERRAL_QUALIFICATION = {
  /** Matches the invitee must complete before the inviter is paid. */
  minMatches: 3,
  /** Each qualifying match must be a real conversation, not a skip. */
  minMatchDurationMs: 60_000,
  /** Karma floor — filters accounts that got reported or behaved badly. */
  minKarmaXp: 50,
  /**
   * The invitee must be active on two SEPARATE UTC days. This single rule is
   * the most expensive one to farm: it forces a real calendar day to pass,
   * capping any farm's throughput at one payout per account per day.
   */
  minDistinctActiveDays: 2,
  /** Grace window in which a referral can still qualify before going stale. */
  qualifyWindowDays: 30,
} as const;

/**
 * ANTI-ABUSE caps. The accounts and the economics are the asset.
 */
export const REFERRAL_LIMITS = {
  /** Referrals a single account may have qualify per UTC day. */
  maxQualifiedPerDay: 5,
  /** Lifetime qualified referrals per account before manual review. */
  maxQualifiedLifetime: 100,
  /**
   * Max accounts that may be attributed to one signup fingerprint (IP or
   * device). Shared networks (dorms, cafes, family homes) are real and common,
   * so this is deliberately permissive — it stops farms, not roommates.
   */
  maxPerFingerprint: 3,
  /** A referral link click is only honored this long after landing. */
  attributionWindowDays: 30,
} as const;

/** Why a referral was refused — drives exact, honest UI copy. */
export type ReferralRejection =
  | 'self_referral'
  | 'already_referred'
  | 'code_not_found'
  | 'code_inactive'
  | 'account_too_old'
  | 'fingerprint_limit'
  | 'inviter_daily_limit'
  | 'inviter_lifetime_limit';

/** Lifecycle of a single referral. */
export type ReferralStatus = 'pending' | 'qualified' | 'rejected' | 'expired';

/**
 * An invitee can only be attributed to a referrer if their account is new.
 * Without this, users would trade codes among established accounts and mint
 * free time from nothing.
 */
export const REFERRAL_MAX_ACCOUNT_AGE_HOURS = 48;

/**
 * Milestones — the status game layered on top of the utility reward.
 *
 * These are cosmetic and karma-bearing ONLY. They never grant plan access
 * beyond the day grants above, because a milestone that gates real capability
 * would recreate the tier ladder through the back door.
 */
export const REFERRAL_MILESTONES: {
  count: number;
  label: string;
  karma: number;
  badgeId: string;
}[] = [
  { count: 1, label: 'Door Opener', karma: 200, badgeId: 'referral_1' },
  { count: 3, label: 'Connector', karma: 500, badgeId: 'referral_3' },
  { count: 10, label: 'Host', karma: 1500, badgeId: 'referral_10' },
  { count: 25, label: 'Gravity', karma: 4000, badgeId: 'referral_25' },
  { count: 50, label: 'Legend of the Lobby', karma: 10000, badgeId: 'referral_50' },
];

/** The next milestone above `count`, or null past the top. */
export function nextReferralMilestone(count: number) {
  return REFERRAL_MILESTONES.find((m) => m.count > count) ?? null;
}

/** The highest milestone reached at `count`. */
export function currentReferralMilestone(count: number) {
  let reached = null as (typeof REFERRAL_MILESTONES)[number] | null;
  for (const m of REFERRAL_MILESTONES) {
    if (count >= m.count) reached = m;
  }
  return reached;
}

/** Karma awarded to the invitee for arriving via an invite. */
export const REFERRAL_INVITEE_KARMA = 100;

/** Public share copy. Brand voice lives in DirCoMedia; this is the in-app default. */
export function referralShareText(code: string, origin = 'https://dirmegle.com'): string {
  return `You never know who's next. Come meet someone on DirMegle — this link gives you ${REFERRAL_REWARD.inviteeDays} days free: ${referralLink(code, origin)}`;
}

/** Canonical invite URL. One builder so the param name can never drift. */
export function referralLink(code: string, origin = 'https://dirmegle.com'): string {
  return `${origin}/?ref=${encodeURIComponent(code)}`;
}
