/**
 * useGames - Socket-based game state management hook
 *
 * Handles all game socket events and provides a clean interface for:
 * - Starting games
 * - Taking game actions (vote, answer, skip, next round)
 * - Tracking game state
 * - Ending games
 */

import { useEffect, useState, useCallback, useRef } from 'react'
import { useSocketStore } from '@/stores/socketStore'
import { useAuthStore } from '@/stores/authStore'

// Map frontend game IDs to backend GameType
export const GAME_TYPE_MAP: Record<string, string> = {
  'trivia': 'trivia',
  'wouldyourather': 'would_you_rather',
  'truth': 'truth_or_dare',
  'drawing': 'drawing', // Not implemented on backend yet
  'wordchain': 'word_chain', // Not implemented on backend yet
  'emoji': 'emoji_only',
  'whomostlikely': 'who_most_likely',
  'speedquestions': 'speed_questions',
}

// Reverse map for display
export const GAME_DISPLAY_NAMES: Record<string, string> = {
  'trivia': 'Quick Trivia',
  'would_you_rather': 'Would You Rather',
  'truth_or_dare': 'Truth or Dare',
  'emoji_only': 'Emoji Only',
  'who_most_likely': "Who's Most Likely",
  'speed_questions': 'Speed Questions',
}

export interface GameState {
  type: string
  status: 'waiting' | 'playing' | 'finished'
  round: number
  maxRounds: number
  scores: Record<string, number>
  players: string[]

  // Game-specific state
  // Would You Rather
  optionA?: string
  optionB?: string
  votes?: Record<string, 'a' | 'b'>
  revealed?: boolean

  // Truth or Dare
  currentPlayerId?: string
  choice?: 'truth' | 'dare'
  prompt?: string
  completed?: boolean

  // Trivia
  question?: string
  options?: string[]
  correctIndex?: number
  answers?: Record<string, number>

  // Who Most Likely
  whoPrompt?: string
  whoVotes?: Record<string, string>

  // Generic
  timeRemaining?: number
}

export interface UseGamesOptions {
  onGameStarted?: (gameType: string, state: GameState) => void
  onGameUpdated?: (state: GameState) => void
  onGameEnded?: (result: GameResult) => void
}

export interface GameResult {
  gameType: string
  winnerId?: string
  scores: Record<string, number>
  xpAwarded: Record<string, number>
  duration: number
}

export function useGames(options: UseGamesOptions = {}) {
  const { socket, status } = useSocketStore()
  const { user } = useAuthStore()
  const [currentGame, setCurrentGame] = useState<GameState | null>(null)
  const [isHost, setIsHost] = useState(false)
  const optionsRef = useRef(options)
  optionsRef.current = options

  const connected = status === 'connected'

  // Subscribe to game events
  useEffect(() => {
    if (!socket || !connected) return

    // Game started by host (or us)
    const handleGameStarted = (data: { gameType: string; state: Record<string, unknown> }) => {
      console.log('[useGames] Game started:', data)

      const state: GameState = {
        type: data.gameType,
        status: 'playing',
        round: (data.state.round as number) || 1,
        maxRounds: (data.state.maxRounds as number) || 5,
        scores: (data.state.scores as Record<string, number>) || {},
        players: (data.state.players as string[]) || [],

        // Would You Rather
        optionA: data.state.optionA as string,
        optionB: data.state.optionB as string,
        votes: data.state.votes as Record<string, 'a' | 'b'>,
        revealed: data.state.revealed as boolean,

        // Truth or Dare
        currentPlayerId: data.state.currentPlayerId as string,
        choice: data.state.choice as 'truth' | 'dare',
        prompt: data.state.prompt as string,
        completed: data.state.completed as boolean,

        // Trivia
        question: data.state.question as string,
        options: data.state.options as string[],
        correctIndex: data.state.correctIndex as number,
        answers: data.state.answers as Record<string, number>,

        // Who Most Likely
        whoPrompt: data.state.prompt as string,
        whoVotes: data.state.votes as Record<string, string>,
      }

      setCurrentGame(state)
      optionsRef.current.onGameStarted?.(data.gameType, state)
    }

    // Game state updated
    const handleGameStateUpdated = (data: Record<string, unknown>) => {
      console.log('[useGames] Game state updated:', data)

      setCurrentGame(prev => {
        if (!prev) return null

        const updated: GameState = {
          ...prev,
          round: (data.round as number) ?? prev.round,
          scores: (data.scores as Record<string, number>) ?? prev.scores,

          // Would You Rather
          optionA: (data.optionA as string) ?? prev.optionA,
          optionB: (data.optionB as string) ?? prev.optionB,
          votes: (data.votes as Record<string, 'a' | 'b'>) ?? prev.votes,
          revealed: (data.revealed as boolean) ?? prev.revealed,

          // Truth or Dare
          currentPlayerId: (data.currentPlayerId as string) ?? prev.currentPlayerId,
          choice: (data.choice as 'truth' | 'dare') ?? prev.choice,
          prompt: (data.prompt as string) ?? prev.prompt,
          completed: (data.completed as boolean) ?? prev.completed,

          // Trivia
          question: (data.question as string) ?? prev.question,
          options: (data.options as string[]) ?? prev.options,
          correctIndex: (data.correctIndex as number) ?? prev.correctIndex,
          answers: (data.answers as Record<string, number>) ?? prev.answers,

          // Who Most Likely
          whoPrompt: (data.prompt as string) ?? prev.whoPrompt,
          whoVotes: (data.votes as Record<string, string>) ?? prev.whoVotes,
        }

        optionsRef.current.onGameUpdated?.(updated)
        return updated
      })
    }

    // Game ended
    const handleGameEnded = (result: GameResult) => {
      console.log('[useGames] Game ended:', result)

      setCurrentGame(prev => prev ? { ...prev, status: 'finished' } : null)

      // Clear game state after a delay to show results
      setTimeout(() => {
        setCurrentGame(null)
      }, 5000)

      optionsRef.current.onGameEnded?.(result)
    }

    socket.on('game:started', handleGameStarted)
    socket.on('game:state_updated', handleGameStateUpdated)
    socket.on('game:ended', handleGameEnded)

    return () => {
      socket.off('game:started', handleGameStarted)
      socket.off('game:state_updated', handleGameStateUpdated)
      socket.off('game:ended', handleGameEnded)
    }
  }, [socket, connected])

  // Start a game (host only)
  const startGame = useCallback((frontendGameId: string) => {
    if (!socket || !connected) {
      console.error('[useGames] Cannot start game: socket not connected')
      return
    }

    const backendGameType = GAME_TYPE_MAP[frontendGameId] || frontendGameId
    console.log('[useGames] Starting game:', frontendGameId, '->', backendGameType)

    setIsHost(true)
    socket.emit('game:start', backendGameType)
  }, [socket, connected])

  // Take a game action
  const gameAction = useCallback((type: string, payload: Record<string, unknown> = {}) => {
    if (!socket || !connected || !currentGame) {
      console.error('[useGames] Cannot take action: no active game')
      return
    }

    console.log('[useGames] Game action:', type, payload)
    socket.emit('game:action', { type, payload })
  }, [socket, connected, currentGame])

  // Vote (Would You Rather, Who Most Likely)
  const vote = useCallback((choice: string) => {
    gameAction('VOTE', { vote: choice, choice })
  }, [gameAction])

  // Answer (Trivia)
  const answer = useCallback((answerIndex: number) => {
    gameAction('ANSWER', { answer: answerIndex, answerIndex })
  }, [gameAction])

  // Choose Truth or Dare
  const chooseTruthOrDare = useCallback((choice: 'truth' | 'dare') => {
    gameAction('choose', { choice })
  }, [gameAction])

  // Complete a dare/truth
  const completeTruthOrDare = useCallback(() => {
    gameAction('complete', {})
  }, [gameAction])

  // Skip a dare/truth
  const skipTruthOrDare = useCallback(() => {
    gameAction('skip', {})
  }, [gameAction])

  // Next round
  const nextRound = useCallback(() => {
    gameAction('NEXT_ROUND', {})
  }, [gameAction])

  // End the game (host only)
  const endGame = useCallback(() => {
    if (!socket || !connected) return

    console.log('[useGames] Ending game')
    socket.emit('game:end')
  }, [socket, connected])

  // Check if current user is the current player (for turn-based games)
  const isMyTurn = currentGame?.currentPlayerId === user?.id

  // Check if all players have voted/answered
  const allVoted = currentGame?.players?.every(p =>
    currentGame.votes?.[p] !== undefined
  ) ?? false

  const allAnswered = currentGame?.players?.every(p =>
    currentGame.answers?.[p] !== undefined
  ) ?? false

  return {
    // State
    currentGame,
    isHost,
    isMyTurn,
    allVoted,
    allAnswered,

    // Actions
    startGame,
    gameAction,
    vote,
    answer,
    chooseTruthOrDare,
    completeTruthOrDare,
    skipTruthOrDare,
    nextRound,
    endGame,
  }
}

export default useGames
