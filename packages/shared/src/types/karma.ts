import type { UserTier } from './user.js';
export type { UserTier } from './user.js';

export interface KarmaTransaction {
  id: string;
  odificuserId: string;
  amount: number;
  reason: KarmaReason;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export type KarmaReason =
  | 'match_time'
  | 'positive_vote'
  | 'negative_vote'
  | 'game_completion'
  | 'game_win'
  | 'challenge_complete'
  | 'host_bonus'
  | 'streak_bonus'
  | 'report_received'
  | 'report_verified'
  | 'instant_skip'
  | 'rage_exit'
  | 'toxic_behavior'
  | 'daily_bonus'
  | 'first_match'
  // Retention layer — earned by showing up and by connecting, never bought.
  | 'streak_day'
  | 'mutual_connection'
  | 'reconnect_accepted'
  // Referral layer — earned by bringing real people in, never bought.
  | 'referral_welcome'
  | 'referral_milestone';

export interface TierDefinition {
  tier: UserTier;
  minXP: number;
  maxXP: number;
  unlocks: TierUnlock[];
  matchQualityMultiplier: number;
  xpMultiplier: number;
}

export interface TierUnlock {
  type: 'mode' | 'feature' | 'cosmetic' | 'monetization';
  name: string;
  description: string;
}

export interface KarmaConfig {
  rewards: Record<KarmaReason, number>;
  penalties: Record<KarmaReason, number>;
  tiers: TierDefinition[];
}

export interface LeaderboardEntry {
  rank: number;
  odificuserId: string;
  username: string;
  avatarUrl?: string;
  karmaXP: number;
  tier: UserTier;
}
