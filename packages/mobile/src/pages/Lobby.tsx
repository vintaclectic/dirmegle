import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { useAuthStore } from '../stores/authStore'

const GAMES = [
  { id: 'trivia', name: 'Trivia', icon: '🧠', color: 'from-blue-500 to-cyan-500' },
  { id: 'reaction', name: 'Reaction', icon: '⚡', color: 'from-yellow-500 to-orange-500' },
  { id: 'memory', name: 'Memory', icon: '🎯', color: 'from-purple-500 to-pink-500' },
  { id: 'typing', name: 'Typing', icon: '⌨️', color: 'from-green-500 to-emerald-500' },
]

export function Lobby() {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const [selectedGame, setSelectedGame] = useState<string | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [onlineCount, setOnlineCount] = useState(0)

  useEffect(() => {
    // Simulate online count
    setOnlineCount(Math.floor(Math.random() * 500) + 100)
  }, [])

  const handleGameSelect = async (gameId: string) => {
    try {
      await Haptics.impact({ style: ImpactStyle.Light })
    } catch {}
    setSelectedGame(selectedGame === gameId ? null : gameId)
  }

  const handleFindMatch = async () => {
    if (!selectedGame) return

    try {
      await Haptics.impact({ style: ImpactStyle.Medium })
    } catch {}

    setIsSearching(true)
    // Simulate matchmaking
    setTimeout(() => {
      setIsSearching(false)
      navigate(`/match/${Date.now()}`)
    }, 2000)
  }

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-dark-950 flex flex-col">
      {/* Header */}
      <div className="px-6 pt-12 pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="w-full h-full rounded-full object-cover" />
              ) : (
                <span className="text-lg font-bold text-white">
                  {user?.username?.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <div className="font-semibold text-white">{user?.username}</div>
              <div className="text-sm text-dark-400 capitalize">{user?.tier} Tier</div>
            </div>
          </div>
          <button
            onClick={() => navigate('/profile')}
            className="p-2 rounded-xl bg-dark-900"
          >
            <svg className="w-6 h-6 text-dark-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Online Counter */}
      <div className="px-6 py-2">
        <div className="flex items-center gap-2 text-sm text-dark-400">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          {onlineCount} players online
        </div>
      </div>

      {/* Game Selection */}
      <div className="flex-1 px-6 py-4">
        <h2 className="text-lg font-semibold text-white mb-4">Choose a Game</h2>
        <div className="grid grid-cols-2 gap-3">
          {GAMES.map((game) => (
            <motion.button
              key={game.id}
              whileTap={{ scale: 0.95 }}
              onClick={() => handleGameSelect(game.id)}
              className={`p-4 rounded-2xl border-2 transition-all ${
                selectedGame === game.id
                  ? 'border-primary-500 bg-primary-500/10'
                  : 'border-dark-800 bg-dark-900'
              }`}
            >
              <div className={`w-12 h-12 mx-auto rounded-xl bg-gradient-to-br ${game.color} flex items-center justify-center mb-3`}>
                <span className="text-2xl">{game.icon}</span>
              </div>
              <div className="font-medium text-white">{game.name}</div>
            </motion.button>
          ))}
        </div>
      </div>

      {/* Find Match Button */}
      <div className="px-6 pb-8 safe-area-bottom space-y-3">
        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={handleFindMatch}
          disabled={!selectedGame || isSearching}
          className={`w-full py-4 rounded-2xl font-semibold text-lg transition-all ${
            selectedGame && !isSearching
              ? 'bg-gradient-to-r from-primary-500 to-accent-500 text-white shadow-lg shadow-primary-500/30'
              : 'bg-dark-800 text-dark-500'
          }`}
        >
          {isSearching ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Finding Match...
            </span>
          ) : (
            'Find Match'
          )}
        </motion.button>

        <button
          onClick={handleLogout}
          className="w-full py-3 rounded-xl bg-dark-900 text-dark-400 font-medium"
        >
          Sign Out
        </button>
      </div>
    </div>
  )
}

export default Lobby
