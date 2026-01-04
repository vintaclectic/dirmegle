import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Gamepad2, X, Timer, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'

export interface GameOverlayProps {
  isOpen: boolean
  onClose: () => void
  onStartGame: (gameType: string) => void
  currentGame?: GameState | null
  className?: string
}

export interface GameState {
  type: string
  status: 'waiting' | 'playing' | 'finished'
  round?: number
  maxRounds?: number
  scores?: Record<string, number>
  timeLeft?: number
  question?: string
  options?: string[]
}

const GAMES = [
  {
    id: 'trivia',
    name: 'Quick Trivia',
    description: 'Answer trivia questions faster than your match!',
    icon: '🧠',
    duration: '2-3 min',
  },
  {
    id: 'wouldyourather',
    name: 'Would You Rather',
    description: 'Find out how alike you are with fun dilemmas',
    icon: '🤔',
    duration: '3-5 min',
  },
  {
    id: 'truth',
    name: 'Truth or Dare',
    description: 'Classic party game to break the ice',
    icon: '🎭',
    duration: '5+ min',
  },
  {
    id: 'drawing',
    name: 'Quick Draw',
    description: 'Draw and guess together',
    icon: '🎨',
    duration: '3-5 min',
  },
  {
    id: 'wordchain',
    name: 'Word Chain',
    description: 'Keep the chain going with related words',
    icon: '🔗',
    duration: '2-3 min',
  },
  {
    id: 'emoji',
    name: 'Emoji Charades',
    description: 'Guess the movie/song from emojis',
    icon: '🎬',
    duration: '3-5 min',
  },
]

export function GameOverlay({
  isOpen,
  onClose,
  onStartGame,
  currentGame,
  className,
}: GameOverlayProps) {
  const [selectedGame, setSelectedGame] = useState<string | null>(null)

  // If there's an active game, show the game UI
  if (currentGame && currentGame.status !== 'finished') {
    return (
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={cn(
            'fixed inset-0 z-50 flex items-center justify-center p-4',
            'bg-dark-950/80 backdrop-blur-sm',
            className
          )}
        >
          <GamePlayUI game={currentGame} onClose={onClose} />
        </motion.div>
      </AnimatePresence>
    )
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={cn(
            'fixed inset-0 z-50 flex items-center justify-center p-4',
            'bg-dark-950/80 backdrop-blur-sm',
            className
          )}
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            className="w-full max-w-2xl bg-dark-900 rounded-2xl border border-dark-700 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-dark-700">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent-500/20 flex items-center justify-center">
                  <Gamepad2 className="w-5 h-5 text-accent-400" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Play a Game</h2>
                  <p className="text-sm text-dark-400">Challenge your match!</p>
                </div>
              </div>
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700 transition-colors"
              >
                <X size={20} />
              </motion.button>
            </div>

            {/* Game grid */}
            <div className="p-6 grid grid-cols-2 sm:grid-cols-3 gap-4 max-h-[60vh] overflow-y-auto">
              {GAMES.map((game) => (
                <motion.button
                  key={game.id}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setSelectedGame(game.id)}
                  className={cn(
                    'p-4 rounded-xl text-left transition-all',
                    'border',
                    selectedGame === game.id
                      ? 'bg-primary-500/20 border-primary-500/50'
                      : 'bg-dark-800/50 border-dark-700 hover:border-dark-500'
                  )}
                >
                  <div className="text-3xl mb-2">{game.icon}</div>
                  <h3 className="font-semibold text-white mb-1">{game.name}</h3>
                  <p className="text-xs text-dark-400 mb-2">{game.description}</p>
                  <div className="flex items-center gap-1 text-xs text-dark-500">
                    <Timer size={12} />
                    {game.duration}
                  </div>
                </motion.button>
              ))}
            </div>

            {/* Footer */}
            <div className="p-6 border-t border-dark-700 flex justify-end gap-3">
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="accent"
                onClick={() => selectedGame && onStartGame(selectedGame)}
                disabled={!selectedGame}
                leftIcon={<Zap size={18} />}
              >
                Start Game
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

interface GamePlayUIProps {
  game: GameState
  onClose: () => void
}

function GamePlayUI({ game }: GamePlayUIProps) {
  const [timeLeft, setTimeLeft] = useState(game.timeLeft || 30)

  useEffect(() => {
    if (game.status !== 'playing') return

    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1))
    }, 1000)

    return () => clearInterval(timer)
  }, [game.status])

  return (
    <motion.div
      initial={{ scale: 0.9, y: 20 }}
      animate={{ scale: 1, y: 0 }}
      className="w-full max-w-lg bg-dark-900 rounded-2xl border border-dark-700 shadow-2xl overflow-hidden"
    >
      {/* Game header */}
      <div className="p-4 border-b border-dark-700 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-2xl">
            {GAMES.find((g) => g.id === game.type)?.icon || '🎮'}
          </span>
          <div>
            <h3 className="font-semibold text-white">
              {GAMES.find((g) => g.id === game.type)?.name || 'Game'}
            </h3>
            <p className="text-xs text-dark-400">
              Round {game.round || 1}/{game.maxRounds || 5}
            </p>
          </div>
        </div>

        {/* Timer */}
        <div
          className={cn(
            'flex items-center gap-2 px-3 py-1 rounded-full',
            timeLeft <= 10 ? 'bg-rose-500/20 text-rose-400' : 'bg-dark-700 text-dark-200'
          )}
        >
          <Timer size={16} />
          <span className="font-mono font-bold">{timeLeft}s</span>
        </div>
      </div>

      {/* Game content */}
      <div className="p-6 text-center">
        {game.question && (
          <h2 className="text-xl font-bold text-white mb-6">{game.question}</h2>
        )}

        {game.options && (
          <div className="space-y-3">
            {game.options.map((option, index) => (
              <motion.button
                key={index}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full p-4 rounded-xl bg-dark-800 border border-dark-700
                         hover:border-primary-500/50 hover:bg-dark-700
                         text-left text-white transition-all"
              >
                <span className="text-primary-400 font-bold mr-3">
                  {String.fromCharCode(65 + index)}
                </span>
                {option}
              </motion.button>
            ))}
          </div>
        )}
      </div>

      {/* Scores */}
      {game.scores && (
        <div className="p-4 border-t border-dark-700 flex justify-center gap-8">
          {Object.entries(game.scores).map(([name, score]) => (
            <div key={name} className="text-center">
              <div className="text-2xl font-bold text-primary-400">{score}</div>
              <div className="text-xs text-dark-400">{name}</div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  )
}

export default GameOverlay
