import { motion } from 'framer-motion'
import { ThumbsUp, ThumbsDown, MoreVertical, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/Avatar'
import { TierBadge, type TierType } from '@/components/ui/Badge'
import { useState } from 'react'

export interface ParticipantCardProps {
  id: string
  username: string
  avatarUrl?: string
  tier: TierType
  karma: number
  matchDuration?: number // in seconds
  onRate?: (rating: 'positive' | 'negative') => void
  onReport?: () => void
  onAddFriend?: () => void
  className?: string
}

export function ParticipantCard({
  username,
  avatarUrl,
  tier,
  karma,
  matchDuration,
  onRate,
  onReport,
  onAddFriend,
  className,
}: ParticipantCardProps) {
  const [hasRated, setHasRated] = useState(false)
  const [showMenu, setShowMenu] = useState(false)

  const handleRate = (rating: 'positive' | 'negative') => {
    if (hasRated) return
    setHasRated(true)
    onRate?.(rating)
  }

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'p-4 rounded-xl bg-dark-800/50 border border-dark-700',
        'hover:border-dark-600 transition-colors',
        className
      )}
    >
      <div className="flex items-start gap-4">
        {/* Avatar */}
        <Avatar
          src={avatarUrl}
          name={username}
          size="lg"
          tier={tier}
        />

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-semibold text-white truncate">{username}</h4>
            <TierBadge tier={tier} showLabel={false} size="sm" />
          </div>

          <div className="flex items-center gap-3 text-sm text-dark-400">
            <span className="flex items-center gap-1">
              <Star size={14} className="text-yellow-400" />
              {karma.toLocaleString()} karma
            </span>
            {matchDuration && (
              <span>{formatDuration(matchDuration)}</span>
            )}
          </div>
        </div>

        {/* More menu */}
        <div className="relative">
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setShowMenu(!showMenu)}
            className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700 transition-colors"
          >
            <MoreVertical size={18} />
          </motion.button>

          {showMenu && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute right-0 top-full mt-1 py-1 rounded-lg bg-dark-700 border border-dark-600 shadow-xl min-w-[140px] z-10"
            >
              <button
                onClick={onAddFriend}
                className="w-full px-3 py-2 text-left text-sm text-dark-200 hover:text-white hover:bg-dark-600 transition-colors"
              >
                Add Friend
              </button>
              <button
                onClick={onReport}
                className="w-full px-3 py-2 text-left text-sm text-rose-400 hover:text-rose-300 hover:bg-dark-600 transition-colors"
              >
                Report User
              </button>
            </motion.div>
          )}
        </div>
      </div>

      {/* Rating buttons */}
      {onRate && (
        <div className="flex items-center gap-2 mt-4 pt-4 border-t border-dark-700">
          <span className="text-sm text-dark-400 mr-auto">
            {hasRated ? 'Thanks for rating!' : 'Rate this match:'}
          </span>

          <motion.button
            whileHover={{ scale: hasRated ? 1 : 1.1 }}
            whileTap={{ scale: hasRated ? 1 : 0.9 }}
            onClick={() => handleRate('positive')}
            disabled={hasRated}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all',
              hasRated
                ? 'bg-dark-700 text-dark-500 cursor-not-allowed'
                : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
            )}
          >
            <ThumbsUp size={16} />
            Good
          </motion.button>

          <motion.button
            whileHover={{ scale: hasRated ? 1 : 1.1 }}
            whileTap={{ scale: hasRated ? 1 : 0.9 }}
            onClick={() => handleRate('negative')}
            disabled={hasRated}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all',
              hasRated
                ? 'bg-dark-700 text-dark-500 cursor-not-allowed'
                : 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
            )}
          >
            <ThumbsDown size={16} />
            Bad
          </motion.button>
        </div>
      )}
    </motion.div>
  )
}

export default ParticipantCard
