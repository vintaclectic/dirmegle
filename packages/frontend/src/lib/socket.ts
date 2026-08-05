import { io, Socket } from 'socket.io-client'

// Empty means same-origin (the tunnel proxies /socket.io). See socketStore.ts —
// `||` would turn that empty into localhost and point users at their own machine.
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:4501'

export interface SocketConfig {
  token?: string
  autoConnect?: boolean
}

export function createSocket(config: SocketConfig = {}): Socket {
  const socket = io(SOCKET_URL, {
    autoConnect: config.autoConnect ?? false,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 10000,
    auth: config.token ? { token: config.token } : undefined,
    transports: ['websocket', 'polling'],
  })

  // Debug logging in development
  if (import.meta.env.DEV) {
    socket.onAny((event, ...args) => {
      console.log(`[Socket] ${event}`, args)
    })
  }

  return socket
}

// Socket event types
export interface MatchmakingEvents {
  'matchmaking:join': {
    mode: string
    interests: string[]
    vibe?: string
  }
  'matchmaking:leave': void
  'matchmaking:queue-status': {
    position: number
    estimatedWait: number
    playersInQueue: number
  }
  'matchmaking:match-found': {
    matchId: string
    participants: unknown[]
  }
  'matchmaking:error': {
    message: string
  }
}

export interface MatchEvents {
  'match:ready': {
    matchId: string
  }
  'match:participant-joined': {
    id: string
    username: string
    tier: string
    avatarUrl?: string
  }
  'match:participant-left': {
    participantId: string
  }
  'match:skip': void
  'match:ended': {
    reason: string
  }
  'match:chat': {
    content: string
  }
  'match:chat-message': {
    id: string
    senderId: string
    senderName: string
    content: string
    timestamp: number
  }
  'match:reaction': {
    type: string
    targetId?: string
  }
}

export interface WebRTCEvents {
  'webrtc:offer': {
    peerId: string
    offer: RTCSessionDescriptionInit
  }
  'webrtc:answer': {
    peerId: string
    answer: RTCSessionDescriptionInit
  }
  'webrtc:ice-candidate': {
    peerId: string
    candidate: RTCIceCandidateInit
  }
}

export interface KarmaEvents {
  'karma:update': {
    amount: number
    reason: string
    total: number
  }
  'karma:achievement': {
    id: string
    name: string
    description: string
    icon: string
  }
}

export type AllSocketEvents = MatchmakingEvents &
  MatchEvents &
  WebRTCEvents &
  KarmaEvents

export default createSocket
