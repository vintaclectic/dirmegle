import { useState, useCallback, useEffect, useRef } from 'react'
import { useSocket } from './useSocket'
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
      if (!isConnected) {
        setError('Not connected to server')
        return
      }

      setIsQueuing(true)
      setError(null)
      setMode(options.mode)
      setStatus('queuing')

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
    [isConnected, emit, setMode, setStatus]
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

  // Handle matchmaking events
  useEffect(() => {
    if (!isConnected) return

    // Queue status updates
    const handleQueueStatus = (status: QueueStatus) => {
      setQueueStatus(status)
    }

    // Match found
    const handleMatchFound = (data: {
      matchId: string
      participants: Participant[]
    }) => {
      if (queueTimeoutRef.current) {
        clearTimeout(queueTimeoutRef.current)
        queueTimeoutRef.current = null
      }

      setIsQueuing(false)
      setQueueStatus(null)
      setStatus('matching')

      // Short delay for transition animation
      setTimeout(() => {
        startMatch(data.matchId, data.participants)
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
    const unsubMatchFound = subscribe('matchmaking:match-found', handleMatchFound)
    const unsubParticipantJoined = subscribe('match:participant-joined', handleParticipantJoined)
    const unsubParticipantLeft = subscribe('match:participant-left', handleParticipantLeft)
    const unsubMatchEnded = subscribe('match:ended', handleMatchEnded)
    const unsubError = subscribe('matchmaking:error', handleError)

    return () => {
      unsubQueueStatus()
      unsubMatchFound()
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
  }
}

export default useMatchmaking
