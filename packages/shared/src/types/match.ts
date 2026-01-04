import type { MatchMode, UserProfile } from './user.js';

export type MatchStatus = 'waiting' | 'connecting' | 'active' | 'ended';

export interface Match {
  id: string;
  mode: MatchMode;
  status: MatchStatus;
  participants: MatchParticipant[];
  teams?: MatchTeam[];
  currentGame?: ActiveGame;
  topic?: string;
  isPublic: boolean;
  spectatorCount: number;
  startedAt?: Date;
  endedAt?: Date;
  createdAt: Date;
}

export interface MatchParticipant {
  id: string;
  odificuserId: string;
  profile: UserProfile;
  teamId?: string;
  isHost: boolean;
  isMuted: boolean;
  isVideoOff: boolean;
  joinedAt: Date;
  xpEarned: number;
  votesReceived: ParticipantVotes;
}

export interface ParticipantVotes {
  positive: number;
  negative: number;
  funny: number;
  interesting: number;
}

export interface MatchTeam {
  id: string;
  name: string;
  participantIds: string[];
  score: number;
  color: string;
}

export interface ActiveGame {
  id: string;
  gameType: string;
  state: Record<string, unknown>;
  startedAt: Date;
  round: number;
  maxRounds: number;
}

export interface MatchmakingRequest {
  userId: string;
  mode: MatchMode;
  partyUserIds?: string[];
  interests?: string[];
  preferredVibes?: string[];
  topicId?: string;
  regionPreference?: string;
}

export interface MatchmakingResult {
  success: boolean;
  matchId?: string;
  error?: string;
  estimatedWaitTime?: number;
  queuePosition?: number;
}

export interface MatchEndSummary {
  matchId: string;
  duration: number;
  xpEarned: number;
  xpBreakdown: XPBreakdown;
  votesReceived: ParticipantVotes;
  gamesPlayed: number;
  newTier?: string;
}

export interface XPBreakdown {
  timeBonus: number;
  voteBonus: number;
  gameBonus: number;
  streakBonus: number;
  firstMatchBonus: number;
}
