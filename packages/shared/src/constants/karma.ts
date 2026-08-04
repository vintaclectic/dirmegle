import type { KarmaConfig, UserTier } from '../types/karma.js';

export const KARMA_REWARDS: Record<string, number> = {
  match_time: 10, // per minute
  positive_vote: 25,
  game_completion: 15,
  game_win: 30,
  challenge_complete: 50,
  host_bonus: 20,
  streak_bonus: 15, // per consecutive match
  daily_bonus: 100,
  first_match: 200,
  // Retention layer. streak_day is a placeholder — the real value is resolved
  // per-day by streakRewardFor(), since it scales with the streak length.
  streak_day: 100,
  mutual_connection: 150,
  reconnect_accepted: 75,
};

export const KARMA_PENALTIES: Record<string, number> = {
  negative_vote: -15,
  report_received: -25,
  report_verified: -100,
  instant_skip: -5, // skip within 10 seconds
  rage_exit: -20,
  toxic_behavior: -50,
};

export const TIER_THRESHOLDS: { tier: UserTier; minXP: number; maxXP: number }[] = [
  { tier: 'newbie', minXP: 0, maxXP: 499 },
  { tier: 'social', minXP: 500, maxXP: 1999 },
  { tier: 'connector', minXP: 2000, maxXP: 4999 },
  { tier: 'host', minXP: 5000, maxXP: 14999 },
  { tier: 'icon', minXP: 15000, maxXP: 49999 },
  { tier: 'legend', minXP: 50000, maxXP: Infinity },
];

export const TIER_UNLOCKS: Record<UserTier, string[]> = {
  newbie: ['Solo matchmaking', 'Basic profile'],
  social: ['Duo matchmaking', 'Interest filters', 'Basic frames'],
  connector: ['Trio matchmaking', 'Vibe tags', 'Animated frames'],
  host: ['Party hosting', 'Create topic rooms', 'Custom themes'],
  icon: ['Public arenas', 'Spectator mode', 'Rare cosmetics'],
  legend: ['Monetization access', 'Creator tools', 'Legendary effects'],
};

export const MATCH_QUALITY_MULTIPLIER: Record<UserTier, number> = {
  newbie: 0.8,
  social: 0.9,
  connector: 1.0,
  host: 1.1,
  icon: 1.2,
  legend: 1.3,
};

export const XP_MULTIPLIER: Record<UserTier, number> = {
  newbie: 1.0,
  social: 1.1,
  connector: 1.2,
  host: 1.3,
  icon: 1.4,
  legend: 1.5,
};

export function getTierFromXP(xp: number): UserTier {
  for (const threshold of TIER_THRESHOLDS) {
    if (xp >= threshold.minXP && xp <= threshold.maxXP) {
      return threshold.tier;
    }
  }
  return 'newbie';
}

export function getXPForNextTier(currentXP: number): number | null {
  const currentTier = getTierFromXP(currentXP);
  const currentIndex = TIER_THRESHOLDS.findIndex(t => t.tier === currentTier);
  if (currentIndex === TIER_THRESHOLDS.length - 1) return null;
  return TIER_THRESHOLDS[currentIndex + 1].minXP - currentXP;
}
