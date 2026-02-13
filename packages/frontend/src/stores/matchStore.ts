import { create } from 'zustand'
import type { TierType } from '@/lib/utils'

export type MatchMode = 'solo' | 'duo' | 'trio' | 'party'
export type MatchStatus = 'idle' | 'queuing' | 'matching' | 'connected' | 'ended'

export interface Participant {
  id: string
  odificuserId?: string
  peerId: string
  username: string
  avatarUrl?: string
  tier: TierType
  isMuted: boolean
  isVideoOff: boolean
  isSpeaking: boolean
  stream?: MediaStream
}

export interface ChatMessage {
  id: string
  senderId: string
  senderName: string
  content: string
  timestamp: number
  type: 'text' | 'system' | 'reaction'
  /** Whether this message was end-to-end encrypted */
  encrypted?: boolean
  /** If decryption failed, the raw error message */
  decryptionError?: string
}

export interface MatchState {
  // Match info
  matchId: string | null
  mode: MatchMode
  status: MatchStatus
  startTime: number | null
  duration: number

  // Participants
  participants: Participant[]
  localParticipant: Participant | null
  pinnedParticipantId: string | null

  // Chat
  messages: ChatMessage[]
  isChatOpen: boolean

  // Local media state
  isMuted: boolean
  isVideoOff: boolean
  localStream: MediaStream | null

  // Preferences
  selectedInterests: string[]
  selectedVibe: string | null

  // Actions
  setMode: (mode: MatchMode) => void
  setStatus: (status: MatchStatus) => void
  setMatchId: (matchId: string | null) => void
  startMatch: (matchId: string, participants: Participant[]) => void
  endMatch: () => void

  // Participants
  addParticipant: (participant: Participant) => void
  removeParticipant: (participantId: string) => void
  updateParticipant: (participantId: string, updates: Partial<Participant>) => void
  setLocalParticipant: (participant: Participant | null) => void
  setPinnedParticipant: (participantId: string | null) => void

  // Media
  setLocalStream: (stream: MediaStream | null) => void
  toggleMute: () => void
  toggleVideo: () => void

  // Chat
  addMessage: (message: ChatMessage) => void
  toggleChat: () => void

  // Preferences
  setSelectedInterests: (interests: string[]) => void
  setSelectedVibe: (vibe: string | null) => void

  // Utils
  reset: () => void
}

const initialState = {
  matchId: null,
  mode: 'solo' as MatchMode,
  status: 'idle' as MatchStatus,
  startTime: null,
  duration: 0,
  participants: [],
  localParticipant: null,
  pinnedParticipantId: null,
  messages: [],
  isChatOpen: false,
  isMuted: false,
  isVideoOff: false,
  localStream: null,
  selectedInterests: [],
  selectedVibe: null,
}

export const useMatchStore = create<MatchState>((set, get) => ({
  ...initialState,

  setMode: (mode) => set({ mode }),

  setStatus: (status) => set({ status }),

  setMatchId: (matchId) => set({ matchId }),

  startMatch: (matchId, participants) => {
    set({
      matchId,
      participants,
      status: 'connected',
      startTime: Date.now(),
      messages: [
        {
          id: 'system-start',
          senderId: 'system',
          senderName: 'System',
          content: 'Match started! Have fun and be respectful.',
          timestamp: Date.now(),
          type: 'system',
        },
      ],
    })
  },

  endMatch: () => {
    const { localStream } = get()
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop())
    }
    set({
      matchId: null,
      status: 'ended',
      participants: [],
      localStream: null,
      startTime: null,
    })
  },

  addParticipant: (participant) => {
    set((state) => ({
      participants: [...state.participants, participant],
      messages: [
        ...state.messages,
        {
          id: `join-${participant.id}`,
          senderId: 'system',
          senderName: 'System',
          content: `${participant.username} joined the match`,
          timestamp: Date.now(),
          type: 'system',
        },
      ],
    }))
  },

  removeParticipant: (participantId) => {
    const participant = get().participants.find((p) => p.id === participantId)
    set((state) => ({
      participants: state.participants.filter((p) => p.id !== participantId),
      pinnedParticipantId:
        state.pinnedParticipantId === participantId ? null : state.pinnedParticipantId,
      messages: participant
        ? [
            ...state.messages,
            {
              id: `leave-${participantId}`,
              senderId: 'system',
              senderName: 'System',
              content: `${participant.username} left the match`,
              timestamp: Date.now(),
              type: 'system',
            },
          ]
        : state.messages,
    }))
  },

  updateParticipant: (participantId, updates) => {
    set((state) => ({
      participants: state.participants.map((p) =>
        p.id === participantId ? { ...p, ...updates } : p
      ),
    }))
  },

  setLocalParticipant: (participant) => set({ localParticipant: participant }),

  setPinnedParticipant: (participantId) => set({ pinnedParticipantId: participantId }),

  setLocalStream: (stream) => set({ localStream: stream }),

  toggleMute: () => {
    const { localStream, isMuted, localParticipant } = get()
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = isMuted
      })
    }
    set({
      isMuted: !isMuted,
      localParticipant: localParticipant
        ? { ...localParticipant, isMuted: !isMuted }
        : null,
    })
  },

  toggleVideo: () => {
    const { localStream, isVideoOff, localParticipant } = get()
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        track.enabled = isVideoOff
      })
    }
    set({
      isVideoOff: !isVideoOff,
      localParticipant: localParticipant
        ? { ...localParticipant, isVideoOff: !isVideoOff }
        : null,
    })
  },

  addMessage: (message) => {
    set((state) => ({
      messages: [...state.messages, message],
    }))
  },

  toggleChat: () => set((state) => ({ isChatOpen: !state.isChatOpen })),

  setSelectedInterests: (interests) => set({ selectedInterests: interests }),

  setSelectedVibe: (vibe) => set({ selectedVibe: vibe }),

  reset: () => {
    const { localStream } = get()
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop())
    }
    set(initialState)
  },
}))

export default useMatchStore
