import type { Match, MatchmakingRequest, MatchmakingResult, MatchEndSummary } from './match.js';
import type { GameAction, GameResult } from './games.js';
import type { UserProfile } from './user.js';

// Client to Server Events
export interface ClientToServerEvents {
  // Matchmaking
  'matchmaking:join': (request: MatchmakingRequest) => void;
  'matchmaking:cancel': () => void;

  // Match
  'match:ready': () => void;
  'match:skip': () => void;
  'match:leave': () => void;
  'match:vote': (vote: { odificuserId: string; type: 'positive' | 'negative' | 'funny' | 'interesting' }) => void;
  'match:report': (report: { odificuserId: string; reason: string; details?: string }) => void;

  // Media
  'media:toggle_video': (enabled: boolean) => void;
  'media:toggle_audio': (enabled: boolean) => void;

  // WebRTC Signaling
  'rtc:offer': (data: { odificuserToUserId: string; offer: RTCSessionDescriptionInit }) => void;
  'rtc:answer': (data: { odificuserToUserId: string; answer: RTCSessionDescriptionInit }) => void;
  'rtc:ice_candidate': (data: { odificuserToUserId: string; candidate: RTCIceCandidateInit }) => void;

  // Games
  'game:start': (gameType: string) => void;
  'game:action': (action: Omit<GameAction, 'odificuserId' | 'timestamp'>) => void;
  'game:end': () => void;

  // Chat
  'chat:message': (message: { text: string; isEmoji?: boolean }) => void;
  'chat:typing': (isTyping: boolean) => void;

  // Spectator
  'spectator:join': (matchId: string) => void;
  'spectator:leave': () => void;
  'spectator:tip': (data: { amount: number; message?: string }) => void;
}

// Server to Client Events
export interface ServerToClientEvents {
  // Connection
  'connection:established': (data: { userId: string; sessionId: string }) => void;
  'connection:error': (error: { code: string; message: string }) => void;

  // Matchmaking
  'matchmaking:searching': (data: { queuePosition: number; estimatedWait: number }) => void;
  'matchmaking:found': (result: MatchmakingResult) => void;
  'matchmaking:cancelled': () => void;
  'matchmaking:error': (error: { code: string; message: string }) => void;

  // Match
  'match:joined': (match: Match) => void;
  'match:participant_joined': (participant: { profile: UserProfile; isHost: boolean }) => void;
  'match:participant_left': (data: { odificuserId: string; reason: string }) => void;
  'match:started': (match: Match) => void;
  'match:ended': (summary: MatchEndSummary) => void;
  'match:vote_received': (vote: { type: string; from: 'anonymous' }) => void;

  // Media
  'media:state_changed': (data: { odificuserId: string; video: boolean; audio: boolean }) => void;

  // WebRTC Signaling
  'rtc:offer': (data: { fromUserId: string; offer: RTCSessionDescriptionInit }) => void;
  'rtc:answer': (data: { fromUserId: string; answer: RTCSessionDescriptionInit }) => void;
  'rtc:ice_candidate': (data: { fromUserId: string; candidate: RTCIceCandidateInit }) => void;
  'rtc:peer_connected': (odificuserId: string) => void;
  'rtc:peer_disconnected': (odificuserId: string) => void;

  // Games
  'game:started': (data: { gameType: string; state: Record<string, unknown> }) => void;
  'game:state_updated': (state: Record<string, unknown>) => void;
  'game:ended': (result: GameResult) => void;

  // Chat
  'chat:message': (data: { fromUserId: string; username: string; text: string; isEmoji?: boolean; timestamp: Date }) => void;
  'chat:typing': (data: { odificuserId: string; isTyping: boolean }) => void;

  // Spectator
  'spectator:count_updated': (count: number) => void;
  'spectator:tip_received': (data: { amount: number; message?: string; from: string }) => void;

  // XP
  'xp:earned': (data: { amount: number; reason: string; total: number }) => void;
  'xp:tier_up': (data: { newTier: string; unlocks: string[] }) => void;

  // Moderation
  'moderation:warning': (data: { reason: string; severity: 'low' | 'medium' | 'high' }) => void;
  'moderation:timeout': (data: { duration: number; reason: string }) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  userId: string;
  username: string;
  tier: string;
  sessionId: string;
  currentMatchId?: string;
  ipAddress: string;
}
