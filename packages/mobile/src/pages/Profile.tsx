import { useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuthStore } from '../stores/authStore'

const TIER_COLORS: Record<string, string> = {
  bronze: 'from-amber-700 to-amber-500',
  silver: 'from-gray-400 to-gray-300',
  gold: 'from-yellow-500 to-yellow-400',
  platinum: 'from-cyan-400 to-cyan-300',
  diamond: 'from-blue-400 to-purple-400',
  master: 'from-purple-500 to-pink-500',
  legend: 'from-red-500 to-orange-500',
}

export function Profile() {
  const navigate = useNavigate()
  const { userId } = useParams()
  const { user } = useAuthStore()

  const isOwnProfile = !userId || userId === user?.id

  const stats = [
    { label: 'Games Played', value: '124' },
    { label: 'Win Rate', value: '67%' },
    { label: 'Karma', value: user?.karma?.toString() || '0' },
    { label: 'Level', value: user?.level?.toString() || '1' },
  ]

  return (
    <div className="min-h-screen bg-dark-950">
      {/* Header */}
      <div className="relative h-48 bg-gradient-to-br from-primary-600 to-accent-600">
        <button
          onClick={() => navigate(-1)}
          className="absolute top-12 left-4 p-2 rounded-full bg-black/30 backdrop-blur-sm"
        >
          <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        {isOwnProfile && (
          <button
            onClick={() => navigate('/profile/edit')}
            className="absolute top-12 right-4 p-2 rounded-full bg-black/30 backdrop-blur-sm"
          >
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </button>
        )}
      </div>

      {/* Avatar */}
      <div className="px-6 -mt-16 relative z-10">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-32 h-32 mx-auto rounded-full border-4 border-dark-950 overflow-hidden"
        >
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className={`w-full h-full bg-gradient-to-br ${TIER_COLORS[user?.tier || 'bronze']} flex items-center justify-center`}>
              <span className="text-4xl font-bold text-white">
                {user?.username?.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
        </motion.div>
      </div>

      {/* User Info */}
      <div className="px-6 pt-4 text-center">
        <h1 className="text-2xl font-bold text-white">{user?.username}</h1>
        <div className={`inline-flex items-center gap-2 mt-2 px-4 py-1.5 rounded-full bg-gradient-to-r ${TIER_COLORS[user?.tier || 'bronze']}`}>
          <span className="text-sm font-semibold text-white capitalize">{user?.tier} Tier</span>
        </div>
      </div>

      {/* Stats */}
      <div className="px-6 py-6">
        <div className="grid grid-cols-2 gap-3">
          {stats.map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: i * 0.1 }}
              className="p-4 rounded-2xl bg-dark-900 text-center"
            >
              <div className="text-2xl font-bold text-white">{stat.value}</div>
              <div className="text-sm text-dark-400">{stat.label}</div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="px-6 pb-8">
        <h2 className="text-lg font-semibold text-white mb-4">Recent Games</h2>
        <div className="space-y-3">
          {[
            { game: 'Trivia', result: 'Won', score: '8-5' },
            { game: 'Reaction', result: 'Lost', score: '12-15' },
            { game: 'Memory', result: 'Won', score: '10-7' },
          ].map((match, i) => (
            <motion.div
              key={i}
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.3 + i * 0.1 }}
              className="flex items-center justify-between p-4 rounded-xl bg-dark-900"
            >
              <div>
                <div className="font-medium text-white">{match.game}</div>
                <div className="text-sm text-dark-400">{match.score}</div>
              </div>
              <div className={`px-3 py-1 rounded-full text-sm font-medium ${
                match.result === 'Won' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
              }`}>
                {match.result}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default Profile
