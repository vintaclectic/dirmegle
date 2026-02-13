import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Gamepad2, X, Timer, Zap, ChevronRight, Check, SkipForward, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { DraggablePanel } from '@/components/ui/DraggablePanel'
import type { GameState } from '@/hooks/useGames'
import type { Participant } from '@/stores/matchStore'

export interface GameOverlayProps {
  isOpen: boolean
  onClose: () => void
  onStartGame: (gameType: string) => void
  currentGame?: GameState | null
  onVote?: (choice: string) => void
  onAnswer?: (answerIndex: number) => void
  onChooseTruthOrDare?: (choice: 'truth' | 'dare') => void
  onCompleteTruthOrDare?: () => void
  onSkipTruthOrDare?: () => void
  onNextRound?: () => void
  onEndGame?: () => void
  isHost?: boolean
  userId?: string
  participants?: Participant[]
  className?: string
}

const GAMES = [
  {
    id: 'wouldyourather',
    name: 'Would You Rather',
    description: 'Choose between two scenarios and see how others voted',
    icon: '\u{1F914}',
    duration: '3-5 min',
  },
  {
    id: 'truth',
    name: 'Truth or Dare',
    description: 'Classic party game to break the ice',
    icon: '\u{1F3AD}',
    duration: '5+ min',
  },
  {
    id: 'trivia',
    name: 'Quick Trivia',
    description: 'Answer trivia questions faster than your match!',
    icon: '\u{1F9E0}',
    duration: '2-3 min',
  },
  {
    id: 'whomostlikely',
    name: "Who's Most Likely",
    description: 'Vote on who fits the prompt best',
    icon: '\u{1F440}',
    duration: '3-5 min',
  },
  {
    id: 'emoji',
    name: 'Emoji Only',
    description: 'Communicate using only emojis!',
    icon: '\u{1F602}',
    duration: '2 min',
  },
  {
    id: 'speedquestions',
    name: 'Speed Questions',
    description: 'Rapid-fire questions to learn about each other',
    icon: '\u26A1',
    duration: '2-3 min',
  },
]

export function GameOverlay({
  isOpen,
  onClose,
  onStartGame,
  currentGame,
  onVote,
  onAnswer,
  onChooseTruthOrDare,
  onCompleteTruthOrDare,
  onSkipTruthOrDare,
  onNextRound,
  onEndGame,
  isHost,
  userId,
  participants,
}: GameOverlayProps) {
  const [selectedGame, setSelectedGame] = useState<string | null>(null)

  // If there's an active game, show the active game in a draggable panel
  if (currentGame && currentGame.status !== 'finished') {
    return (
      <AnimatePresence>
        <DraggablePanel
          id="game-active"
          title={getGameTitle(currentGame.type)}
          icon={<Gamepad2 size={14} className="text-accent-400" />}
          visible
          onClose={onClose}
          defaultSize={{ width: 460, height: 520 }}
          minSize={{ width: 340, height: 360 }}
          maxSize={{ width: 700, height: 800 }}
          defaultPosition={{
            x: Math.max(20, window.innerWidth / 2 - 230),
            y: Math.max(80, window.innerHeight / 2 - 260),
          }}
          resizable
          showMinimize
          contentClassName="overflow-y-auto"
        >
          <ActiveGameUI
            game={currentGame}
            onClose={onClose}
            onVote={onVote}
            onAnswer={onAnswer}
            onChooseTruthOrDare={onChooseTruthOrDare}
            onCompleteTruthOrDare={onCompleteTruthOrDare}
            onSkipTruthOrDare={onSkipTruthOrDare}
            onNextRound={onNextRound}
            onEndGame={onEndGame}
            isHost={isHost}
            userId={userId}
            participants={participants}
          />
        </DraggablePanel>
      </AnimatePresence>
    )
  }

  // Game picker - also a floating draggable panel (not a full-screen blackout)
  return (
    <AnimatePresence>
      {isOpen && (
        <DraggablePanel
          id="game-picker"
          title="Play a Game"
          icon={<Gamepad2 size={14} className="text-accent-400" />}
          visible
          onClose={onClose}
          defaultSize={{ width: 540, height: 520 }}
          minSize={{ width: 380, height: 400 }}
          maxSize={{ width: 720, height: 700 }}
          defaultPosition={{
            x: Math.max(20, window.innerWidth / 2 - 270),
            y: Math.max(80, window.innerHeight / 2 - 260),
          }}
          resizable
          showMinimize
          contentClassName="flex flex-col overflow-hidden"
        >
          {/* Game grid */}
          <div className="flex-1 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 overflow-y-auto">
            {GAMES.map((game) => (
              <motion.button
                key={game.id}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setSelectedGame(game.id)}
                className={cn(
                  'p-3 rounded-xl text-left transition-all',
                  'border',
                  selectedGame === game.id
                    ? 'bg-primary-500/20 border-primary-500/50 ring-2 ring-primary-500/30'
                    : 'bg-dark-800/50 border-dark-700 hover:border-dark-500'
                )}
              >
                <div className="text-2xl mb-1.5">{game.icon}</div>
                <h3 className="font-semibold text-white text-sm mb-0.5">{game.name}</h3>
                <p className="text-xs text-dark-400 mb-1.5 line-clamp-2">{game.description}</p>
                <div className="flex items-center gap-1 text-xs text-dark-500">
                  <Timer size={11} />
                  {game.duration}
                </div>
              </motion.button>
            ))}
          </div>

          {/* Footer */}
          <div className="p-3 border-t border-dark-700 flex justify-end gap-2 shrink-0">
            <Button variant="ghost" onClick={onClose} size="sm">
              Cancel
            </Button>
            <Button
              variant="accent"
              onClick={() => selectedGame && onStartGame(selectedGame)}
              disabled={!selectedGame}
              leftIcon={<Zap size={16} />}
              size="sm"
            >
              Start Game
            </Button>
          </div>
        </DraggablePanel>
      )}
    </AnimatePresence>
  )
}

function getGameTitle(type: string): string {
  const map: Record<string, string> = {
    would_you_rather: 'Would You Rather',
    truth_or_dare: 'Truth or Dare',
    trivia: 'Quick Trivia',
    who_most_likely: "Who's Most Likely",
    emoji_only: 'Emoji Only',
    speed_questions: 'Speed Questions',
  }
  return map[type] || type
}

// =============================================================================
// Active Game UI (rendered inside the draggable panel)
// =============================================================================

interface ActiveGameUIProps {
  game: GameState
  onClose: () => void
  onVote?: (choice: string) => void
  onAnswer?: (answerIndex: number) => void
  onChooseTruthOrDare?: (choice: 'truth' | 'dare') => void
  onCompleteTruthOrDare?: () => void
  onSkipTruthOrDare?: () => void
  onNextRound?: () => void
  onEndGame?: () => void
  isHost?: boolean
  userId?: string
  participants?: Participant[]
}

function ActiveGameUI({
  game,
  onClose,
  onVote,
  onAnswer,
  onChooseTruthOrDare,
  onCompleteTruthOrDare,
  onSkipTruthOrDare,
  onNextRound,
  onEndGame,
  isHost,
  userId,
  participants,
}: ActiveGameUIProps) {
  const [timeLeft, setTimeLeft] = useState(30)
  const [selectedOption, setSelectedOption] = useState<string | number | null>(null)
  const [hasVoted, setHasVoted] = useState(false)

  // Timer
  useEffect(() => {
    if (game.status !== 'playing') return

    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1))
    }, 1000)

    return () => clearInterval(timer)
  }, [game.status])

  // Reset selection when round changes
  useEffect(() => {
    setSelectedOption(null)
    setHasVoted(false)
    setTimeLeft(30)
  }, [game.round])

  // Check if user has already voted/answered
  useEffect(() => {
    if (userId) {
      const voted = game.votes?.[userId] !== undefined || game.answers?.[userId] !== undefined
      setHasVoted(voted)
    }
  }, [game.votes, game.answers, userId])

  const handleVote = (choice: string) => {
    if (hasVoted) return
    setSelectedOption(choice)
    setHasVoted(true)
    onVote?.(choice)
  }

  const handleAnswer = (index: number) => {
    if (hasVoted) return
    setSelectedOption(index)
    setHasVoted(true)
    onAnswer?.(index)
  }

  // Get game-specific content
  const renderGameContent = () => {
    switch (game.type) {
      case 'would_you_rather':
        return (
          <WouldYouRatherUI
            optionA={game.optionA || 'Option A'}
            optionB={game.optionB || 'Option B'}
            votes={game.votes || {}}
            revealed={game.revealed || false}
            onVote={handleVote}
            selectedOption={selectedOption as string}
            hasVoted={hasVoted}
            participants={participants}
          />
        )

      case 'truth_or_dare':
        return (
          <TruthOrDareUI
            currentPlayerId={game.currentPlayerId}
            choice={game.choice}
            prompt={game.prompt}
            completed={game.completed || false}
            onChoose={onChooseTruthOrDare}
            onComplete={onCompleteTruthOrDare}
            onSkip={onSkipTruthOrDare}
            userId={userId}
            participants={participants}
          />
        )

      case 'trivia':
        return (
          <TriviaUI
            question={game.question || 'Loading question...'}
            options={game.options || []}
            correctIndex={game.correctIndex}
            answers={game.answers || {}}
            revealed={game.revealed || false}
            onAnswer={handleAnswer}
            selectedOption={selectedOption as number}
            hasVoted={hasVoted}
          />
        )

      case 'who_most_likely':
        return (
          <WhoMostLikelyUI
            prompt={game.whoPrompt || game.prompt || 'Loading prompt...'}
            votes={game.whoVotes || game.votes as Record<string, string> || {}}
            revealed={game.revealed || false}
            onVote={handleVote}
            selectedOption={selectedOption as string}
            hasVoted={hasVoted}
            participants={participants}
          />
        )

      default:
        return (
          <div className="text-center py-8">
            <p className="text-dark-400">Game type: {game.type}</p>
            <p className="text-dark-500 text-sm mt-2">This game is coming soon!</p>
          </div>
        )
    }
  }

  const gameInfo = GAMES.find(g =>
    g.id === game.type ||
    (g.id === 'wouldyourather' && game.type === 'would_you_rather') ||
    (g.id === 'truth' && game.type === 'truth_or_dare') ||
    (g.id === 'whomostlikely' && game.type === 'who_most_likely')
  )

  return (
    <div className="flex flex-col h-full">
      {/* Game sub-header with round and timer */}
      <div className="px-4 py-2.5 border-b border-dark-700/50 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-lg">{gameInfo?.icon || '\u{1F3AE}'}</span>
          <span className="text-xs text-dark-400">
            Round {game.round || 1}/{game.maxRounds || 5}
          </span>
        </div>

        {/* Timer */}
        <div
          className={cn(
            'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs',
            timeLeft <= 10 ? 'bg-rose-500/20 text-rose-400' : 'bg-dark-700/60 text-dark-200'
          )}
        >
          <Timer size={12} />
          <span className="font-mono font-bold">{timeLeft}s</span>
        </div>
      </div>

      {/* Game content */}
      <div className="flex-1 p-4 overflow-y-auto">
        {renderGameContent()}
      </div>

      {/* Scores */}
      {game.scores && Object.keys(game.scores).length > 0 && (
        <div className="px-4 py-2.5 border-t border-dark-700/50 flex justify-center gap-6 shrink-0">
          {Object.entries(game.scores).map(([playerId, score]) => {
            const player = participants?.find(p => p.id === playerId || p.odificuserId === playerId)
            return (
              <div key={playerId} className="text-center">
                <div className="text-lg font-bold text-primary-400">{score}</div>
                <div className="text-xs text-dark-400">{player?.username || 'Player'}</div>
              </div>
            )
          })}
        </div>
      )}

      {/* Controls */}
      <div className="px-3 py-2.5 border-t border-dark-700/50 flex justify-between gap-2 shrink-0">
        <Button variant="ghost" onClick={onClose} size="sm">
          <X size={14} className="mr-1" /> Exit
        </Button>

        <div className="flex gap-2">
          {game.revealed && isHost && (
            <Button variant="primary" onClick={onNextRound} size="sm">
              Next <ChevronRight size={14} className="ml-0.5" />
            </Button>
          )}
          {isHost && (
            <Button variant="danger" onClick={onEndGame} size="sm">
              End
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

// ============ Would You Rather ============
interface WouldYouRatherUIProps {
  optionA: string
  optionB: string
  votes: Record<string, 'a' | 'b'>
  revealed: boolean
  onVote: (choice: string) => void
  selectedOption: string | null
  hasVoted: boolean
  participants?: Participant[]
}

function WouldYouRatherUI({
  optionA,
  optionB,
  votes,
  revealed,
  onVote,
  selectedOption,
  hasVoted,
  participants: _participants,
}: WouldYouRatherUIProps) {
  const voteCountA = Object.values(votes).filter(v => v === 'a').length
  const voteCountB = Object.values(votes).filter(v => v === 'b').length
  const totalVotes = voteCountA + voteCountB
  const percentA = totalVotes > 0 ? Math.round((voteCountA / totalVotes) * 100) : 50
  const percentB = totalVotes > 0 ? Math.round((voteCountB / totalVotes) * 100) : 50

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-bold text-white text-center mb-4">
        Would You Rather...
      </h2>

      <motion.button
        whileHover={!hasVoted ? { scale: 1.02 } : {}}
        whileTap={!hasVoted ? { scale: 0.98 } : {}}
        onClick={() => !hasVoted && onVote('a')}
        disabled={hasVoted}
        className={cn(
          'w-full p-4 rounded-xl border-2 text-left transition-all relative overflow-hidden',
          selectedOption === 'a'
            ? 'bg-primary-500/30 border-primary-500'
            : hasVoted
              ? 'bg-dark-800/50 border-dark-700'
              : 'bg-dark-800 border-dark-700 hover:border-primary-500/50'
        )}
      >
        {revealed && (
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${percentA}%` }}
            className="absolute inset-y-0 left-0 bg-primary-500/20"
          />
        )}
        <div className="relative z-10 flex justify-between items-center">
          <div>
            <span className="text-primary-400 font-bold mr-2">A</span>
            <span className="text-white text-sm">{optionA}</span>
          </div>
          {revealed && (
            <span className="text-primary-400 font-bold text-sm">{percentA}%</span>
          )}
        </div>
      </motion.button>

      <div className="text-center text-dark-500 font-medium text-xs">OR</div>

      <motion.button
        whileHover={!hasVoted ? { scale: 1.02 } : {}}
        whileTap={!hasVoted ? { scale: 0.98 } : {}}
        onClick={() => !hasVoted && onVote('b')}
        disabled={hasVoted}
        className={cn(
          'w-full p-4 rounded-xl border-2 text-left transition-all relative overflow-hidden',
          selectedOption === 'b'
            ? 'bg-accent-500/30 border-accent-500'
            : hasVoted
              ? 'bg-dark-800/50 border-dark-700'
              : 'bg-dark-800 border-dark-700 hover:border-accent-500/50'
        )}
      >
        {revealed && (
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${percentB}%` }}
            className="absolute inset-y-0 left-0 bg-accent-500/20"
          />
        )}
        <div className="relative z-10 flex justify-between items-center">
          <div>
            <span className="text-accent-400 font-bold mr-2">B</span>
            <span className="text-white text-sm">{optionB}</span>
          </div>
          {revealed && (
            <span className="text-accent-400 font-bold text-sm">{percentB}%</span>
          )}
        </div>
      </motion.button>

      {hasVoted && !revealed && (
        <p className="text-center text-dark-400 text-xs mt-3">
          <Users size={12} className="inline mr-1" />
          Waiting for others to vote...
        </p>
      )}
    </div>
  )
}

// ============ Truth or Dare ============
interface TruthOrDareUIProps {
  currentPlayerId?: string
  choice?: 'truth' | 'dare'
  prompt?: string
  completed: boolean
  onChoose?: (choice: 'truth' | 'dare') => void
  onComplete?: () => void
  onSkip?: () => void
  userId?: string
  participants?: Participant[]
}

function TruthOrDareUI({
  currentPlayerId,
  choice,
  prompt,
  completed,
  onChoose,
  onComplete,
  onSkip,
  userId,
  participants,
}: TruthOrDareUIProps) {
  const isMyTurn = currentPlayerId === userId
  const currentPlayer = participants?.find(p => p.id === currentPlayerId || p.odificuserId === currentPlayerId)

  if (!choice) {
    return (
      <div className="space-y-5 text-center">
        <h2 className="text-lg font-bold text-white">
          {isMyTurn ? "It's your turn!" : `${currentPlayer?.username || 'Player'}'s turn`}
        </h2>

        {isMyTurn ? (
          <div className="flex gap-3 justify-center">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => onChoose?.('truth')}
              className="px-6 py-3 rounded-xl bg-primary-500/20 border-2 border-primary-500/50
                       text-primary-400 font-bold hover:bg-primary-500/30 transition-all"
            >
              {'\u{1F914}'} Truth
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => onChoose?.('dare')}
              className="px-6 py-3 rounded-xl bg-accent-500/20 border-2 border-accent-500/50
                       text-accent-400 font-bold hover:bg-accent-500/30 transition-all"
            >
              {'\u{1F3AD}'} Dare
            </motion.button>
          </div>
        ) : (
          <p className="text-dark-400 text-sm">Waiting for {currentPlayer?.username || 'player'} to choose...</p>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5 text-center">
      <div className={cn(
        'inline-block px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider',
        choice === 'truth'
          ? 'bg-primary-500/20 text-primary-400'
          : 'bg-accent-500/20 text-accent-400'
      )}>
        {choice === 'truth' ? '\u{1F914} Truth' : '\u{1F3AD} Dare'}
      </div>

      <h2 className="text-xl font-bold text-white">{prompt}</h2>

      <p className="text-dark-400 text-sm">
        {isMyTurn ? 'Complete the challenge!' : `${currentPlayer?.username || 'Player'} must answer/complete this!`}
      </p>

      {isMyTurn && !completed && (
        <div className="flex gap-3 justify-center pt-2">
          <Button variant="ghost" onClick={onSkip} size="sm" leftIcon={<SkipForward size={14} />}>
            Skip (-5 pts)
          </Button>
          <Button variant="primary" onClick={onComplete} size="sm" leftIcon={<Check size={14} />}>
            Done! (+10 pts)
          </Button>
        </div>
      )}
    </div>
  )
}

// ============ Trivia ============
interface TriviaUIProps {
  question: string
  options: string[]
  correctIndex?: number
  answers: Record<string, number>
  revealed: boolean
  onAnswer: (index: number) => void
  selectedOption: number | null
  hasVoted: boolean
}

function TriviaUI({
  question,
  options,
  correctIndex,
  revealed,
  onAnswer,
  selectedOption,
  hasVoted,
}: TriviaUIProps) {
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-bold text-white text-center mb-4">{question}</h2>

      <div className="space-y-2">
        {options.map((option, index) => {
          const isCorrect = revealed && index === correctIndex
          const isSelected = selectedOption === index
          const isWrong = revealed && isSelected && !isCorrect

          return (
            <motion.button
              key={index}
              whileHover={!hasVoted ? { scale: 1.02 } : {}}
              whileTap={!hasVoted ? { scale: 0.98 } : {}}
              onClick={() => !hasVoted && onAnswer(index)}
              disabled={hasVoted}
              className={cn(
                'w-full p-3 rounded-xl border-2 text-left transition-all text-sm',
                isCorrect
                  ? 'bg-emerald-500/30 border-emerald-500'
                  : isWrong
                    ? 'bg-rose-500/30 border-rose-500'
                    : isSelected
                      ? 'bg-primary-500/30 border-primary-500'
                      : hasVoted
                        ? 'bg-dark-800/50 border-dark-700'
                        : 'bg-dark-800 border-dark-700 hover:border-primary-500/50'
              )}
            >
              <span className={cn(
                'font-bold mr-2',
                isCorrect
                  ? 'text-emerald-400'
                  : isWrong
                    ? 'text-rose-400'
                    : 'text-primary-400'
              )}>
                {String.fromCharCode(65 + index)}
              </span>
              <span className="text-white">{option}</span>
              {isCorrect && <span className="float-right">{'\u2713'}</span>}
            </motion.button>
          )
        })}
      </div>

      {hasVoted && !revealed && (
        <p className="text-center text-dark-400 text-xs mt-3">
          <Users size={12} className="inline mr-1" />
          Waiting for others to answer...
        </p>
      )}
    </div>
  )
}

// ============ Who Most Likely ============
interface WhoMostLikelyUIProps {
  prompt: string
  votes: Record<string, string>
  revealed: boolean
  onVote: (choice: string) => void
  selectedOption: string | null
  hasVoted: boolean
  participants?: Participant[]
}

function WhoMostLikelyUI({
  prompt,
  votes,
  revealed,
  onVote,
  selectedOption,
  hasVoted,
  participants,
}: WhoMostLikelyUIProps) {
  const voteCounts: Record<string, number> = {}
  Object.values(votes).forEach(votedFor => {
    voteCounts[votedFor] = (voteCounts[votedFor] || 0) + 1
  })

  const totalVotes = Object.keys(votes).length
  const maxVotes = Math.max(...Object.values(voteCounts), 0)

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-bold text-white text-center mb-4">{prompt}</h2>

      <div className="grid grid-cols-2 gap-2">
        {participants?.map((participant) => {
          const playerId = participant.odificuserId || participant.id
          const isSelected = selectedOption === playerId
          const voteCount = voteCounts[playerId] || 0
          const percent = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0
          const isWinner = revealed && voteCount === maxVotes && maxVotes > 0

          return (
            <motion.button
              key={playerId}
              whileHover={!hasVoted ? { scale: 1.03 } : {}}
              whileTap={!hasVoted ? { scale: 0.97 } : {}}
              onClick={() => !hasVoted && onVote(playerId)}
              disabled={hasVoted}
              className={cn(
                'p-3 rounded-xl border-2 text-center transition-all relative overflow-hidden',
                isWinner
                  ? 'bg-amber-500/30 border-amber-500'
                  : isSelected
                    ? 'bg-primary-500/30 border-primary-500'
                    : hasVoted
                      ? 'bg-dark-800/50 border-dark-700'
                      : 'bg-dark-800 border-dark-700 hover:border-primary-500/50'
              )}
            >
              {revealed && (
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${percent}%` }}
                  className={cn(
                    'absolute inset-x-0 bottom-0',
                    isWinner ? 'bg-amber-500/20' : 'bg-primary-500/20'
                  )}
                />
              )}
              <div className="relative z-10">
                <div className="text-xl mb-1">
                  {participant.avatarUrl ? (
                    <img src={participant.avatarUrl} alt="" className="w-8 h-8 rounded-full mx-auto" />
                  ) : (
                    '\u{1F464}'
                  )}
                </div>
                <p className="text-white font-medium text-sm">{participant.username}</p>
                {revealed && (
                  <p className={cn(
                    'text-xs font-bold mt-0.5',
                    isWinner ? 'text-amber-400' : 'text-dark-400'
                  )}>
                    {percent}% ({voteCount} votes)
                  </p>
                )}
                {isWinner && <span className="text-amber-400">{'\u{1F451}'}</span>}
              </div>
            </motion.button>
          )
        })}
      </div>

      {hasVoted && !revealed && (
        <p className="text-center text-dark-400 text-xs mt-3">
          <Users size={12} className="inline mr-1" />
          Waiting for others to vote...
        </p>
      )}
    </div>
  )
}

export default GameOverlay
