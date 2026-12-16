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
  'match:report': (
    report: { odificuserId: string; reason: string; details?: string; block?: boolean },
    ack?: (result: { ok: boolean; suspended?: boolean; message?: string }) => void
  ) => void;

  // Media
  'media:toggle_video': (enabled: boolean) => void;
  'media:toggle_audio': (enabled: boolean) => void;

  // WebRTC Signaling (Legacy)
  'rtc:offer': (data: { odificuserToUserId: string; offer: RTCSessionDescriptionInit }) => void;
  'rtc:answer': (data: { odificuserToUserId: string; answer: RTCSessionDescriptionInit }) => void;
  'rtc:ice_candidate': (data: { odificuserToUserId: string; candidate: RTCIceCandidateInit }) => void;

  // WebRTC Signaling (Modern)
  'webrtc:offer': (data: { targetUserId: string; sdp: RTCSessionDescriptionInit }) => void;
  'webrtc:answer': (data: { targetUserId: string; sdp: RTCSessionDescriptionInit }) => void;
  'webrtc:ice-candidate': (data: { targetUserId: string; candidate: RTCIceCandidateInit }) => void;

  // Games
  'game:start': (gameType: string) => void;
  'game:action': (action: Omit<GameAction, 'odificuserId' | 'timestamp'>) => void;
  'game:end': () => void;

  // Chat (supports both plaintext and E2EE encrypted messages)
  'chat:message': (message: {
    text: string;
    isEmoji?: boolean;
    /** When true, `text` contains base64-encoded ciphertext -- relay as-is */
    encrypted?: boolean;
    /** Base64-encoded nonce for decryption (required when encrypted=true) */
    nonce?: string;
    /** Ratchet counter for ordering/dedup (required when encrypted=true) */
    counter?: number;
  }) => void;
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

  // WebRTC Signaling (Legacy)
  'rtc:offer': (data: { fromUserId: string; offer: RTCSessionDescriptionInit }) => void;
  'rtc:answer': (data: { fromUserId: string; answer: RTCSessionDescriptionInit }) => void;
  'rtc:ice_candidate': (data: { fromUserId: string; candidate: RTCIceCandidateInit }) => void;
  'rtc:peer_connected': (odificuserId: string) => void;
  'rtc:peer_disconnected': (odificuserId: string) => void;

  // WebRTC Signaling (Modern)
  'webrtc:offer': (data: { fromUserId: string; sdp: RTCSessionDescriptionInit }) => void;
  'webrtc:answer': (data: { fromUserId: string; sdp: RTCSessionDescriptionInit }) => void;
  'webrtc:ice-candidate': (data: { fromUserId: string; candidate: RTCIceCandidateInit }) => void;

  // Games
  'game:started': (data: { gameType: string; state: Record<string, unknown> }) => void;
  'game:state_updated': (state: Record<string, unknown>) => void;
  'game:ended': (result: GameResult) => void;

  // Chat (relays encrypted messages opaquely when encrypted=true)
  'chat:message': (data: {
    fromUserId: string;
    username: string;
    text: string;
    isEmoji?: boolean;
    timestamp: Date;
    /** When true, `text` is ciphertext -- do not display raw */
    encrypted?: boolean;
    /** Base64-encoded nonce (present when encrypted=true) */
    nonce?: string;
    /** Ratchet counter (present when encrypted=true) */
    counter?: number;
  }) => void;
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

// DTS||PES Phase 1 - E2EE Signaling Types (preparation for Phase 2)
export interface EncryptedPayload {
  ciphertext: string;
  nonce: string;
  publicKey: string;
  ephemeralPublicKey?: string;
}

export interface EncryptedSignalingMessage {
  type: 'offer' | 'answer' | 'ice-candidate';
  matchId: string;
  from: string;
  to: string;
  payload: EncryptedPayload;
  timestamp: number;
}

export interface KeyExchangeMessage {
  matchId: string;
  userId: string;
  publicKey: string;
  timestamp: number;
}

// DTS||PES Phase 3 - E2EE Chat Message Types
export interface EncryptedChatPayload {
  /** Base64-encoded ciphertext (XSalsa20-Poly1305) */
  ciphertext: string;
  /** Base64-encoded 24-byte random nonce */
  nonce: string;
  /** Monotonic ratchet counter for ordering and dedup */
  counter: number;
  /** Discriminator -- always true for encrypted messages */
  encrypted: true;
}
