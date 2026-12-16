import type { Socket, Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
  Match,
  MatchMode,
  MatchParticipant,
  UserProfile,
  UserTier,
} from '@dirmegle/shared';

// Extended Socket type with our event definitions
export type SignalingSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

// Extended Server type
export type SignalingServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

// Authenticated user data attached to socket
export interface AuthenticatedUser {
  userId: string;
  username: string;
  tier: UserTier;
  profile: UserProfile;
  sessionId: string;
  ipAddress: string;
}

// Room participant with socket reference
export interface RoomParticipant {
  odificuserId: string;
  socketId: string;
  profile: UserProfile;
  isHost: boolean;
  joinedAt: Date;
  mediaState: MediaState;
  isReady: boolean;
}

export interface MediaState {
  video: boolean;
  audio: boolean;
}

// Room state stored in memory and Redis
export interface Room {
  id: string;
  mode: MatchMode;
  participants: Map<string, RoomParticipant>;
  status: 'waiting' | 'connecting' | 'active' | 'ended';
  hostId: string;
  currentGame?: {
    type: string;
    state: Record<string, unknown>;
    startedAt: Date;
  };
  isPublic: boolean;
  spectatorCount: number;
  createdAt: Date;
  startedAt?: Date;
}

// Matchmaking queue entry
export interface QueueEntry {
  odificuserId: string;
  socketId: string;
  mode: MatchMode;
  tier: UserTier;
  tierScore: number;
  interests: string[];
  preferredVibes: string[];
  partyUserIds?: string[];
  topicId?: string;
  regionPreference?: string;
  sex?: string; // 'male' | 'female'
  countryCode?: string; // ISO 3166-1 alpha-2
  preferCountry?: string; // 'worldwide' | ISO country code
  preferSex?: string; // 'both' | 'male' | 'female'
  blocked?: string[]; // ids this user must never be paired with
  queuedAt: number;
}

// Match result from matchmaking
export interface MatchResult {
  matchId: string;
  participants: QueueEntry[];
  mode: MatchMode;
}

// WebRTC signaling data
export interface RTCOfferData {
  toUserId: string;
  offer: RTCSessionDescriptionInit;
}

export interface RTCAnswerData {
  toUserId: string;
  answer: RTCSessionDescriptionInit;
}

export interface RTCIceCandidateData {
  toUserId: string;
  candidate: RTCIceCandidateInit;
}

// Chat message
export interface ChatMessage {
  id: string;
  fromUserId: string;
  username: string;
  text: string;
  isEmoji?: boolean;
  timestamp: Date;
}

// Vote types
export type VoteType = 'positive' | 'negative' | 'funny' | 'interesting';

export interface Vote {
  fromUserId: string;
  toUserId: string;
  type: VoteType;
  timestamp: Date;
}

// Serializable room state for Redis
export interface SerializedRoom {
  id: string;
  mode: MatchMode;
  participants: Array<{
    odificuserId: string;
    socketId: string;
    profile: UserProfile;
    isHost: boolean;
    joinedAt: string;
    mediaState: MediaState;
    isReady: boolean;
  }>;
  status: 'waiting' | 'connecting' | 'active' | 'ended';
  hostId: string;
  currentGame?: {
    type: string;
    state: Record<string, unknown>;
    startedAt: string;
  };
  isPublic: boolean;
  spectatorCount: number;
  createdAt: string;
  startedAt?: string;
}

// Tier scores for matchmaking quality
export const TIER_SCORES: Record<UserTier, number> = {
  newbie: 0,
  social: 100,
  connector: 250,
  host: 500,
  icon: 1000,
  legend: 2000,
};

// Get tier score for matchmaking
export function getTierScore(tier: UserTier): number {
  return TIER_SCORES[tier] ?? 0;
}
