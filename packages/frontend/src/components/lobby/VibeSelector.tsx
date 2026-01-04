import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

export interface VibeSelectorProps {
  selectedVibe: string | null
  onSelectVibe: (vibe: string | null) => void
  className?: string
}

interface VibeOption {
  id: string
  label: string
  emoji: string
  description: string
  gradient: string
}

const vibes: VibeOption[] = [
  {
    id: 'chill',
    label: 'Chill',
    emoji: '😌',
    description: 'Relaxed conversation',
    gradient: 'from-blue-500 to-cyan-400',
  },
  {
    id: 'hype',
    label: 'Hype',
    emoji: '🔥',
    description: 'High energy vibes',
    gradient: 'from-orange-500 to-red-500',
  },
  {
    id: 'deep',
    label: 'Deep',
    emoji: '🌙',
    description: 'Meaningful talks',
    gradient: 'from-purple-600 to-indigo-500',
  },
  {
    id: 'fun',
    label: 'Fun',
    emoji: '🎉',
    description: 'Games & laughs',
    gradient: 'from-pink-500 to-rose-400',
  },
  {
    id: 'creative',
    label: 'Creative',
    emoji: '🎨',
    description: 'Share & create',
    gradient: 'from-emerald-500 to-teal-400',
  },
  {
    id: 'random',
    label: 'Random',
    emoji: '🎲',
    description: 'Surprise me!',
    gradient: 'from-violet-500 to-fuchsia-500',
  },
]

export function VibeSelector({
  selectedVibe,
  onSelectVibe,
  className,
}: VibeSelectorProps) {
  return (
    <div className={cn('space-y-4', className)}>
      <h3 className="text-lg font-semibold text-dark-100">What's Your Vibe?</h3>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {vibes.map((vibe, index) => {
          const isSelected = selectedVibe === vibe.id

          return (
            <motion.button
              key={vibe.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.05 }}
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => onSelectVibe(isSelected ? null : vibe.id)}
              className={cn(
                'relative p-4 rounded-xl text-center',
                'border transition-all duration-300',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                isSelected
                  ? 'border-white/20 bg-gradient-to-br shadow-lg'
                  : 'border-dark-700 bg-dark-900/50 hover:border-dark-500'
              )}
              style={
                isSelected
                  ? {
                      backgroundImage: `linear-gradient(to bottom right, var(--tw-gradient-stops))`,
                    }
                  : undefined
              }
            >
              {/* Gradient overlay for selected state */}
              {isSelected && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className={cn(
                    'absolute inset-0 rounded-xl bg-gradient-to-br opacity-20',
                    vibe.gradient
                  )}
                />
              )}

              <div className="relative z-10">
                {/* Emoji */}
                <motion.div
                  animate={{
                    scale: isSelected ? [1, 1.2, 1] : 1,
                    rotate: isSelected ? [0, -10, 10, 0] : 0,
                  }}
                  transition={{ duration: 0.4 }}
                  className="text-3xl mb-2"
                >
                  {vibe.emoji}
                </motion.div>

                {/* Label */}
                <h4
                  className={cn(
                    'font-semibold text-sm transition-colors',
                    isSelected ? 'text-white' : 'text-dark-200'
                  )}
                >
                  {vibe.label}
                </h4>

                {/* Description - shown on larger screens */}
                <p
                  className={cn(
                    'text-xs mt-1 hidden sm:block transition-colors',
                    isSelected ? 'text-white/70' : 'text-dark-400'
                  )}
                >
                  {vibe.description}
                </p>
              </div>

              {/* Selected indicator */}
              {isSelected && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className={cn(
                    'absolute -top-1 -right-1 w-4 h-4 rounded-full',
                    'bg-gradient-to-br flex items-center justify-center',
                    vibe.gradient
                  )}
                >
                  <svg
                    className="w-2.5 h-2.5 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={3}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </motion.div>
              )}
            </motion.button>
          )
        })}
      </div>

      {/* Current vibe indicator */}
      {selectedVibe && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-center gap-2 text-sm text-dark-400"
        >
          <span>Current vibe:</span>
          <span className="font-medium text-dark-200">
            {vibes.find((v) => v.id === selectedVibe)?.emoji}{' '}
            {vibes.find((v) => v.id === selectedVibe)?.label}
          </span>
        </motion.div>
      )}
    </div>
  )
}

export default VibeSelector
