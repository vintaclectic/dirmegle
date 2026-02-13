import { useState, useCallback, useEffect, useRef } from 'react'
import { useSocket } from './useSocket'
import { useSocketStore } from '@/stores/socketStore'
import { useMatchStore, type MatchMode, type Participant } from '@/stores/matchStore'

export interface MatchmakingOptions {
  mode: MatchMode
  interests?: string[]
  vibe?: string
}

export interface QueueStatus {
  position: number
  estimatedWait: number // in seconds
  playersInQueue: number
}

export interface UseMatchmakingReturn {
  isQueuing: boolean
  queueStatus: QueueStatus | null
  error: string | null
  joinQueue: (options: MatchmakingOptions) => void
  leaveQueue: () => void
  skipMatch: () => void
  forceReset: () => void
}

export function useMatchmaking(): UseMatchmakingReturn {
  const [isQueuing, setIsQueuing] = useState(false)
  const [queueStatus, setQueueStatus] = useState<QueueStatus | null>(null)
  const [error, setError] = useState<string | null>(null)

  const { emit, subscribe, isConnected } = useSocket()
  const {
    setStatus,
    startMatch,
    endMatch,
    addParticipant,
    removeParticipant,
    setMode,
  } = useMatchStore()

  const queueTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Join the matchmaking queue
  const joinQueue = useCallback(
    (options: MatchmakingOptions) => {
      console.log('[Matchmaking] joinQueue called, isQueuing:', isQueuing, 'isConnected:', isConnected)

      // Prevent double-joining
      if (isQueuing) {
        console.log('[Matchmaking] Already queuing, ignoring duplicate request')
        return
      }

      if (!isConnected) {
        console.log('[Matchmaking] Not connected to server!')
        setError('Not connected to server')
        return
      }

      console.log('[Matchmaking] Setting isQueuing=true and emitting')
      setIsQueuing(true)
      setError(null)
      setMode(options.mode)
      setStatus('queuing')

      console.log('[Matchmaking] Emitting matchmaking:join')
      emit('matchmaking:join', {
        mode: options.mode,
        interests: options.interests || [],
        vibe: options.vibe,
      })

      // Set a timeout for matchmaking
      queueTimeoutRef.current = setTimeout(() => {
        setError('Matchmaking timeout - please try again')
        leaveQueue()
      }, 120000) // 2 minutes timeout
    },
    [isQueuing, isConnected, emit, setMode, setStatus]
  )

  // Leave the matchmaking queue
  const leaveQueue = useCallback(() => {
    if (queueTimeoutRef.current) {
      clearTimeout(queueTimeoutRef.current)
      queueTimeoutRef.current = null
    }

    setIsQueuing(false)
    setQueueStatus(null)
    setStatus('idle')

    emit('matchmaking:leave')
  }, [emit, setStatus])

  // Skip the current match
  const skipMatch = useCallback(() => {
    emit('match:skip')
    endMatch()
  }, [emit, endMatch])

  // Force reset all matchmaking state (emergency reset)
  const forceReset = useCallback(() => {
    // Clear timeout
    if (queueTimeoutRef.current) {
      clearTimeout(queueTimeoutRef.current)
      queueTimeoutRef.current = null
    }

    // Clear local state
    setIsQueuing(false)
    setQueueStatus(null)
    setError(null)
    setStatus('idle')
    endMatch()

    // Send cancel/leave events to server (will be ignored if not in queue/match)
    emit('matchmaking:cancel')
    emit('matchmaking:leave')
    emit('match:leave')

    // Force reconnect to clear any stale server-side state
    useSocketStore.getState().reconnect()

    console.log('[Matchmaking] Force reset completed')
  }, [emit, setStatus, endMatch])

  // Handle matchmaking events
  useEffect(() => {
    if (!isConnected) return

    // Queue status updates
    const handleQueueStatus = (status: QueueStatus) => {
      setQueueStatus(status)
    }

    // Match found (initial notification)
    const handleMatchFound = (data: { success: boolean; matchId: string }) => {
      console.log('[Matchmaking] Match found:', data)
      if (queueTimeoutRef.current) {
        clearTimeout(queueTimeoutRef.current)
        queueTimeoutRef.current = null
      }
      setIsQueuing(false)
      setQueueStatus(null)
      setStatus('matching')
    }

    // Match joined (full match data with participants)
    // Server sends: { id, participants: [{ odificuserId, profile: { username, avatarUrl, tier }, isMuted, isVideoOff, ... }] }
    // Frontend expects: { id, participants: [{ id, peerId, username, avatarUrl, tier, isMuted, isVideoOff, isSpeaking }] }
    const handleMatchJoined = (match: any) => {
      console.log('[Matchmaking] Match joined:', match)

      if (!match || !match.id) {
        console.error('[Matchmaking] Invalid match data received')
        return
      }

      // Transform server participant format to frontend format
      const transformedParticipants: Participant[] = (match.participants || []).map((p: any) => ({
        id: p.id || p.odificuserId,
        odificuserId: p.odificuserId,
        peerId: p.odificuserId, // Use odificuserId as peerId for now
        username: p.profile?.username || 'Unknown',
        avatarUrl: p.profile?.avatarUrl,
        tier: p.profile?.tier || 'newbie',
        isMuted: p.isMuted || false,
        isVideoOff: p.isVideoOff || false,
        isSpeaking: false,
      }))

      console.log('[Matchmaking] Transformed participants:', transformedParticipants)

      // Short delay for transition animation
      setTimeout(() => {
        startMatch(match.id, transformedParticipants)
      }, 500)
    }

    // Participant joined
    const handleParticipantJoined = (participant: Participant) => {
      addParticipant(participant)
    }

    // Participant left
    const handleParticipantLeft = (data: { participantId: string }) => {
      removeParticipant(data.participantId)
    }

    // Match ended
    const handleMatchEnded = (data: { reason: string }) => {
      console.log('[Matchmaking] Match ended:', data.reason)
      endMatch()
    }

    // Matchmaking error
    const handleError = (data: { message: string }) => {
      setError(data.message)
      setIsQueuing(false)
      setQueueStatus(null)
      setStatus('idle')
    }

    const unsubQueueStatus = subscribe('matchmaking:queue-status', handleQueueStatus)
    const unsubMatchFound = subscribe('matchmaking:found', handleMatchFound)
    const unsubMatchJoined = subscribe('match:joined', handleMatchJoined)
    const unsubParticipantJoined = subscribe('match:participant-joined', handleParticipantJoined)
    const unsubParticipantLeft = subscribe('match:participant-left', handleParticipantLeft)
    const unsubMatchEnded = subscribe('match:ended', handleMatchEnded)
    const unsubError = subscribe('matchmaking:error', handleError)

    return () => {
      unsubQueueStatus()
      unsubMatchFound()
      unsubMatchJoined()
      unsubParticipantJoined()
      unsubParticipantLeft()
      unsubMatchEnded()
      unsubError()
    }
  }, [
    isConnected,
    subscribe,
    setStatus,
    startMatch,
    endMatch,
    addParticipant,
    removeParticipant,
  ])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (queueTimeoutRef.current) {
        clearTimeout(queueTimeoutRef.current)
      }
    }
  }, [])

  return {
    isQueuing,
    queueStatus,
    error,
    joinQueue,
    leaveQueue,
    skipMatch,
    forceReset,
  }
}

export default useMatchmaking
