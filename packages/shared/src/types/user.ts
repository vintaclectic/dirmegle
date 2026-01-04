export type UserTier = 'newbie' | 'social' | 'connector' | 'host' | 'icon' | 'legend';

export type UserStatus = 'online' | 'in_match' | 'idle' | 'offline';

export interface User {
  id: string;
  username: string;
  avatarUrl?: string;
  karmaXP: number;
  tier: UserTier;
  status: UserStatus;
  interests: string[];
  vibesTags: string[];
  matchHistory: MatchHistoryEntry[];
  cosmetics: UserCosmetics;
  stats: UserStats;
  moderationScore: number;
  createdAt: Date;
  lastActiveAt: Date;
}

export interface MatchHistoryEntry {
  matchId: string;
  mode: MatchMode;
  duration: number;
  xpEarned: number;
  outcome: 'completed' | 'skipped' | 'reported';
  timestamp: Date;
}

export interface UserCosmetics {
  frameId?: string;
  badgeIds: string[];
  effectId?: string;
  themeId?: string;
}

export interface UserStats {
  totalMatches: number;
  totalTime: number;
  positiveVotes: number;
  negativeVotes: number;
  gamesPlayed: number;
  gamesWon: number;
  reportsReceived: number;
  reportsSubmitted: number;
}

export interface UserProfile {
  id: string;
  username: string;
  avatarUrl?: string;
  tier: UserTier;
  karmaXP: number;
  vibesTags: string[];
  cosmetics: UserCosmetics;
  stats: Pick<UserStats, 'totalMatches' | 'positiveVotes' | 'gamesWon'>;
}

export type MatchMode = 'solo' | 'duo' | 'trio' | 'party' | 'arena' | 'topic';
