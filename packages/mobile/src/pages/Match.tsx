import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

export function Match() {
  const navigate = useNavigate()
  const { matchId } = useParams()
  const [matchState, setMatchState] = useState<'connecting' | 'playing' | 'finished'>('connecting')
  const [score, setScore] = useState({ you: 0, opponent: 0 })
  const [timeLeft, setTimeLeft] = useState(60)

  useEffect(() => {
    // Simulate connection
    const connectTimer = setTimeout(() => {
      setMatchState('playing')
    }, 2000)

    return () => clearTimeout(connectTimer)
  }, [])

  useEffect(() => {
    if (matchState !== 'playing') return

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setMatchState('finished')
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [matchState])

  const handleTap = async () => {
    if (matchState !== 'playing') return

    try {
      await Haptics.impact({ style: ImpactStyle.Light })
    } catch {}

    setScore((prev) => ({ ...prev, you: prev.you + 1 }))
  }

  const handleLeave = () => {
    navigate('/lobby')
  }

  if (matchState === 'connecting') {
    return (
      <div className="min-h-screen bg-dark-950 flex flex-col items-center justify-center px-6">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
          className="w-20 h-20 rounded-full border-4 border-primary-500 border-t-transparent mb-6"
        />
        <h2 className="text-xl font-semibold text-white mb-2">Connecting...</h2>
        <p className="text-dark-400">Finding your opponent</p>
      </div>
    )
  }

  if (matchState === 'finished') {
    const won = score.you > score.opponent
    return (
      <div className="min-h-screen bg-dark-950 flex flex-col items-center justify-center px-6">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="text-6xl mb-6"
        >
          {won ? '🏆' : '😢'}
        </motion.div>
        <h2 className="text-2xl font-bold text-white mb-2">
          {won ? 'Victory!' : 'Defeat'}
        </h2>
        <p className="text-dark-400 mb-8">
          Final Score: {score.you} - {score.opponent}
        </p>
        <button
          onClick={handleLeave}
          className="px-8 py-4 rounded-2xl bg-gradient-to-r from-primary-500 to-accent-500 text-white font-semibold"
        >
          Back to Lobby
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-dark-950 flex flex-col">
      {/* Header */}
      <div className="px-6 pt-12 pb-4">
        <div className="flex items-center justify-between">
          <div className="text-center flex-1">
            <div className="text-3xl font-bold text-white">{score.you}</div>
            <div className="text-sm text-dark-400">You</div>
          </div>
          <div className="px-4">
            <div className="w-16 h-16 rounded-full bg-dark-800 flex items-center justify-center">
              <span className="text-2xl font-bold text-primary-500">{timeLeft}</span>
            </div>
          </div>
          <div className="text-center flex-1">
            <div className="text-3xl font-bold text-white">{score.opponent}</div>
            <div className="text-sm text-dark-400">Opponent</div>
          </div>
        </div>
      </div>

      {/* Game Area */}
      <div className="flex-1 flex items-center justify-center px-6">
        <motion.button
          whileTap={{ scale: 0.9 }}
          onTap={handleTap}
          className="w-48 h-48 rounded-full bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center shadow-2xl shadow-primary-500/30"
        >
          <span className="text-white text-xl font-semibold">TAP!</span>
        </motion.button>
      </div>

      {/* Opponent simulation */}
      {matchState === 'playing' && (
        <OpponentSimulator onScore={() => setScore((prev) => ({ ...prev, opponent: prev.opponent + 1 }))} />
      )}

      {/* Leave Button */}
      <div className="px-6 pb-8 safe-area-bottom">
        <button
          onClick={handleLeave}
          className="w-full py-3 rounded-xl bg-dark-900 text-dark-400 font-medium"
        >
          Leave Match
        </button>
      </div>
    </div>
  )
}

// Simulate opponent scoring
function OpponentSimulator({ onScore }: { onScore: () => void }) {
  useEffect(() => {
    const interval = setInterval(() => {
      if (Math.random() > 0.3) {
        onScore()
      }
    }, 1000)

    return () => clearInterval(interval)
  }, [onScore])

  return null
}

export default Match
