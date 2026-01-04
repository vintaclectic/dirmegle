import { motion } from 'framer-motion'
import { User, Users, UserPlus, PartyPopper } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { MatchMode } from '@/stores/matchStore'

export interface ModeSelectorProps {
  selectedMode: MatchMode
  onSelectMode: (mode: MatchMode) => void
  className?: string
}

interface ModeConfig {
  id: MatchMode
  label: string
  description: string
  participants: string
  icon: typeof User
  color: string
  gradient: string
}

const modes: ModeConfig[] = [
  {
    id: 'solo',
    label: 'Solo',
    description: '1-on-1 random matching',
    participants: '2 people',
    icon: User,
    color: 'primary',
    gradient: 'from-primary-600 to-primary-400',
  },
  {
    id: 'duo',
    label: 'Duo',
    description: '2v2 group chat',
    participants: '4 people',
    icon: Users,
    color: 'accent',
    gradient: 'from-accent-600 to-accent-400',
  },
  {
    id: 'trio',
    label: 'Trio',
    description: '3v3 social session',
    participants: '6 people',
    icon: UserPlus,
    color: 'purple',
    gradient: 'from-purple-600 to-purple-400',
  },
  {
    id: 'party',
    label: 'Party',
    description: 'Up to 12 people',
    participants: '2-12 people',
    icon: PartyPopper,
    color: 'rose',
    gradient: 'from-rose-600 to-amber-400',
  },
]

export function ModeSelector({
  selectedMode,
  onSelectMode,
  className,
}: ModeSelectorProps) {
  return (
    <div className={cn('grid grid-cols-2 lg:grid-cols-4 gap-4', className)}>
      {modes.map((mode, index) => {
        const isSelected = selectedMode === mode.id
        const Icon = mode.icon

        return (
          <motion.button
            key={mode.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            whileHover={{ scale: 1.02, y: -4 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectMode(mode.id)}
            className={cn(
              'relative p-6 rounded-2xl text-left',
              'border transition-all duration-300',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
              isSelected
                ? 'bg-gradient-to-br from-dark-800 to-dark-900 border-primary-500/50 shadow-glow'
                : 'bg-dark-900/50 border-dark-700 hover:border-dark-500'
            )}
          >
            {/* Selection glow effect */}
            {isSelected && (
              <motion.div
                layoutId="mode-selector-glow"
                className="absolute inset-0 rounded-2xl bg-primary-500/10"
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              />
            )}

            {/* Content */}
            <div className="relative z-10">
              {/* Icon */}
              <motion.div
                animate={{
                  scale: isSelected ? 1.1 : 1,
                  rotate: isSelected ? [0, -10, 10, 0] : 0,
                }}
                transition={{ duration: 0.3 }}
                className={cn(
                  'w-12 h-12 rounded-xl flex items-center justify-center mb-4',
                  'bg-gradient-to-br',
                  mode.gradient
                )}
              >
                <Icon className="w-6 h-6 text-white" />
              </motion.div>

              {/* Label */}
              <h3
                className={cn(
                  'text-lg font-bold mb-1 transition-colors',
                  isSelected ? 'text-white' : 'text-dark-200'
                )}
              >
                {mode.label}
              </h3>

              {/* Description */}
              <p className="text-sm text-dark-400 mb-2">{mode.description}</p>

              {/* Participants badge */}
              <span
                className={cn(
                  'inline-block px-2 py-0.5 rounded-full text-xs font-medium',
                  isSelected
                    ? 'bg-primary-500/20 text-primary-300'
                    : 'bg-dark-800 text-dark-400'
                )}
              >
                {mode.participants}
              </span>
            </div>

            {/* Selection indicator */}
            {isSelected && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="absolute top-3 right-3 w-3 h-3 rounded-full bg-primary-500 shadow-glow-sm"
              />
            )}
          </motion.button>
        )
      })}
    </div>
  )
}

export default ModeSelector
