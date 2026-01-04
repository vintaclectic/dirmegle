import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

export interface ProgressBarProps {
  value: number
  max?: number
  variant?: 'primary' | 'accent' | 'gradient' | 'xp'
  size?: 'sm' | 'md' | 'lg'
  showLabel?: boolean
  label?: string
  animated?: boolean
  glow?: boolean
  className?: string
}

const variants = {
  primary: 'bg-primary-500',
  accent: 'bg-accent-500',
  gradient: 'bg-gradient-to-r from-primary-500 via-purple-500 to-accent-500',
  xp: 'bg-gradient-to-r from-primary-600 via-primary-500 to-accent-400',
}

const sizes = {
  sm: 'h-1.5',
  md: 'h-2.5',
  lg: 'h-4',
}

const glowColors = {
  primary: 'shadow-[0_0_10px_rgba(139,92,246,0.5)]',
  accent: 'shadow-[0_0_10px_rgba(6,182,212,0.5)]',
  gradient: 'shadow-[0_0_10px_rgba(139,92,246,0.3),0_0_10px_rgba(6,182,212,0.3)]',
  xp: 'shadow-[0_0_10px_rgba(139,92,246,0.4)]',
}

export function ProgressBar({
  value,
  max = 100,
  variant = 'primary',
  size = 'md',
  showLabel = false,
  label,
  animated = true,
  glow = false,
  className,
}: ProgressBarProps) {
  const percentage = Math.min(100, Math.max(0, (value / max) * 100))

  return (
    <div className={cn('w-full', className)}>
      {(showLabel || label) && (
        <div className="flex items-center justify-between mb-2 text-sm">
          {label && <span className="text-dark-200 font-medium">{label}</span>}
          {showLabel && (
            <span className="text-dark-400">
              {value.toLocaleString()} / {max.toLocaleString()}
            </span>
          )}
        </div>
      )}

      <div
        className={cn(
          'relative w-full rounded-full overflow-hidden',
          'bg-dark-800',
          sizes[size]
        )}
      >
        {/* Background pattern */}
        <div className="absolute inset-0 bg-gradient-to-r from-dark-800 via-dark-700 to-dark-800 opacity-50" />

        {/* Progress fill */}
        <motion.div
          initial={animated ? { width: 0 } : false}
          animate={{ width: `${percentage}%` }}
          transition={{
            type: 'spring',
            stiffness: 100,
            damping: 20,
            duration: 0.8,
          }}
          className={cn(
            'relative h-full rounded-full',
            variants[variant],
            glow && glowColors[variant]
          )}
        >
          {/* Shimmer effect */}
          {percentage > 0 && (
            <motion.div
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              animate={{
                x: ['-100%', '100%'],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: 'linear',
              }}
            />
          )}
        </motion.div>

        {/* Animated dots at the end */}
        {percentage > 5 && animated && (
          <motion.div
            className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white/50"
            animate={{
              left: `calc(${percentage}% - 8px)`,
              opacity: [0.3, 0.8, 0.3],
            }}
            transition={{
              opacity: {
                duration: 1.5,
                repeat: Infinity,
                ease: 'easeInOut',
              },
              left: {
                type: 'spring',
                stiffness: 100,
                damping: 20,
              },
            }}
          />
        )}
      </div>
    </div>
  )
}

export interface XPProgressBarProps {
  currentXP: number
  requiredXP: number
  level: number
  className?: string
}

export function XPProgressBar({
  currentXP,
  requiredXP,
  level,
  className,
}: XPProgressBarProps) {
  const percentage = Math.min(100, (currentXP / requiredXP) * 100)

  return (
    <div className={cn('w-full', className)}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-primary-400 bg-primary-500/20 px-2 py-0.5 rounded-full">
            LVL {level}
          </span>
          <span className="text-sm text-dark-400">
            {currentXP.toLocaleString()} / {requiredXP.toLocaleString()} XP
          </span>
        </div>
        <span className="text-xs font-semibold text-primary-300">
          {Math.round(percentage)}%
        </span>
      </div>

      <div className="relative h-3 rounded-full overflow-hidden bg-dark-800 border border-dark-700">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          transition={{
            type: 'spring',
            stiffness: 80,
            damping: 20,
          }}
          className="h-full rounded-full bg-gradient-to-r from-primary-600 via-primary-500 to-accent-400"
        >
          {/* Shimmer */}
          <motion.div
            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
            animate={{ x: ['-200%', '200%'] }}
            transition={{
              duration: 3,
              repeat: Infinity,
              ease: 'linear',
            }}
          />
        </motion.div>

        {/* Level markers */}
        <div className="absolute inset-0 flex">
          {[25, 50, 75].map((mark) => (
            <div
              key={mark}
              className="absolute h-full w-px bg-dark-600"
              style={{ left: `${mark}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

export default ProgressBar
