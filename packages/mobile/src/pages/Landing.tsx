import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuthStore } from '../stores/authStore'

export function Landing() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()

  const handleGetStarted = () => {
    if (isAuthenticated) {
      navigate('/lobby')
    } else {
      navigate('/auth')
    }
  }

  return (
    <div className="min-h-screen bg-dark-950 flex flex-col">
      {/* Hero Section */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="w-24 h-24 rounded-3xl bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center mb-6 shadow-2xl shadow-primary-500/30"
        >
          <span className="text-5xl font-bold text-white">D</span>
        </motion.div>

        <motion.h1
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-4xl font-bold text-white mb-3"
        >
          Dirmegle
        </motion.h1>

        <motion.p
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-xl text-dark-300 mb-2"
        >
          Meet. Match. Play.
        </motion.p>

        <motion.p
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="text-dark-400 mb-8 max-w-xs"
        >
          Connect with gamers worldwide through random video matches and challenge each other to epic mini-games.
        </motion.p>

        {/* Features */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="grid grid-cols-3 gap-4 mb-8 w-full max-w-sm"
        >
          <div className="text-center">
            <div className="text-3xl mb-2">🎮</div>
            <div className="text-xs text-dark-400">Mini Games</div>
          </div>
          <div className="text-center">
            <div className="text-3xl mb-2">📹</div>
            <div className="text-xs text-dark-400">Video Chat</div>
          </div>
          <div className="text-center">
            <div className="text-3xl mb-2">🏆</div>
            <div className="text-xs text-dark-400">Rank Up</div>
          </div>
        </motion.div>
      </div>

      {/* CTA Button */}
      <div className="px-6 pb-8 safe-area-bottom">
        <motion.button
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.6 }}
          whileTap={{ scale: 0.98 }}
          onClick={handleGetStarted}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-primary-500 to-accent-500 text-white font-semibold text-lg shadow-lg shadow-primary-500/30"
        >
          {isAuthenticated ? 'Enter Lobby' : 'Get Started'}
        </motion.button>
      </div>
    </div>
  )
}

export default Landing
