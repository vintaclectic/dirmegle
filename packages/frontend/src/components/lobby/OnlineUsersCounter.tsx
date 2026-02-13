import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Users, Zap, Globe, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'

interface OnlineUsersCounterProps {
  className?: string
  variant?: 'compact' | 'expanded' | 'hero'
}

export function OnlineUsersCounter({ className, variant = 'expanded' }: OnlineUsersCounterProps) {
  const [count, setCount] = useState(0)
  const [displayCount, setDisplayCount] = useState(0)
  const [isIncreasing, setIsIncreasing] = useState(true)

  // Simulate getting online count - in production, this would come from websocket
  useEffect(() => {
    // Start with a realistic base count
    const baseCount = 1247 + Math.floor(Math.random() * 500)
    setCount(baseCount)
    setDisplayCount(baseCount)

    // Simulate fluctuations
    const interval = setInterval(() => {
      setCount(prev => {
        const change = Math.floor(Math.random() * 20) - 8 // -8 to +12
        const newCount = Math.max(800, prev + change)
        setIsIncreasing(change > 0)
        return newCount
      })
    }, 3000 + Math.random() * 2000)

    return () => clearInterval(interval)
  }, [])

  // Animate count changes
  useEffect(() => {
    if (displayCount === count) return

    const diff = count - displayCount
    const step = Math.ceil(Math.abs(diff) / 20)
    const direction = diff > 0 ? 1 : -1

    const timer = setInterval(() => {
      setDisplayCount(prev => {
        const next = prev + step * direction
        if ((direction > 0 && next >= count) || (direction < 0 && next <= count)) {
          clearInterval(timer)
          return count
        }
        return next
      })
    }, 30)

    return () => clearInterval(timer)
  }, [count, displayCount])

  const formattedCount = displayCount.toLocaleString()

  if (variant === 'compact') {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className={cn(
          'flex items-center gap-2 px-3 py-1.5 rounded-full',
          'bg-dark-800/80 border border-gold-500/20',
          className
        )}
      >
        {/* Pulsing dot */}
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
        </span>
        <span className="text-sm font-medium text-white">{formattedCount}</span>
        <span className="text-xs text-dark-400">online</span>
      </motion.div>
    )
  }

  if (variant === 'hero') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn(
          'relative overflow-hidden rounded-2xl p-6',
          'bg-gradient-to-br from-dark-800/90 via-dark-800/80 to-dark-900/90',
          'border border-gold-500/20 shadow-2xl',
          className
        )}
      >
        {/* Animated background glow */}
        <motion.div
          className="absolute inset-0 opacity-30"
          animate={{
            background: [
              'radial-gradient(circle at 20% 50%, rgba(234, 179, 8, 0.3), transparent 50%)',
              'radial-gradient(circle at 80% 50%, rgba(234, 179, 8, 0.3), transparent 50%)',
              'radial-gradient(circle at 50% 20%, rgba(234, 179, 8, 0.3), transparent 50%)',
              'radial-gradient(circle at 50% 80%, rgba(234, 179, 8, 0.3), transparent 50%)',
              'radial-gradient(circle at 20% 50%, rgba(234, 179, 8, 0.3), transparent 50%)',
            ],
          }}
          transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
        />

        <div className="relative z-10">
          {/* Header */}
          <div className="flex items-center gap-2 mb-4">
            <div className="p-2 rounded-lg bg-gold-500/20">
              <Globe className="w-5 h-5 text-gold-400" />
            </div>
            <span className="text-sm font-medium text-dark-300">Users Online Right Now</span>
          </div>

          {/* Count */}
          <div className="flex items-end gap-3 mb-4">
            <motion.span
              key={displayCount}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-5xl font-bold bg-gradient-to-r from-gold-300 via-gold-400 to-gold-300 bg-clip-text text-transparent"
            >
              {formattedCount}
            </motion.span>

            {/* Trend indicator */}
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              className={cn(
                'flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium',
                isIncreasing
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-dark-700 text-dark-400'
              )}
            >
              {isIncreasing && <TrendingUp className="w-3 h-3" />}
              <span>{isIncreasing ? 'Growing' : 'Active'}</span>
            </motion.div>
          </div>

          {/* Live indicator bar */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 shadow-lg shadow-emerald-500/50" />
              </span>
              <span className="text-sm text-emerald-400 font-medium">Live</span>
            </div>
            <div className="flex-1 h-1 rounded-full bg-dark-700 overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-gold-500 via-emerald-400 to-gold-500 rounded-full"
                animate={{ x: ['-100%', '100%'] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                style={{ width: '50%' }}
              />
            </div>
          </div>
        </div>
      </motion.div>
    )
  }

  // Default expanded variant
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className={cn(
        'relative overflow-hidden rounded-xl p-4',
        'bg-gradient-to-r from-dark-800/90 to-dark-900/90',
        'border border-gold-500/20',
        'shadow-lg shadow-gold-500/5',
        className
      )}
    >
      {/* Subtle animated border glow */}
      <motion.div
        className="absolute inset-0 rounded-xl opacity-50"
        animate={{
          boxShadow: [
            'inset 0 0 20px rgba(234, 179, 8, 0.1)',
            'inset 0 0 30px rgba(234, 179, 8, 0.2)',
            'inset 0 0 20px rgba(234, 179, 8, 0.1)',
          ],
        }}
        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
      />

      <div className="relative z-10 flex items-center gap-4">
        {/* Icon with pulse effect */}
        <div className="relative">
          <motion.div
            className="absolute inset-0 rounded-xl bg-gold-500/20 blur-lg"
            animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0.8, 0.5] }}
            transition={{ duration: 2, repeat: Infinity }}
          />
          <div className="relative p-3 rounded-xl bg-gradient-to-br from-gold-500/20 to-gold-600/10 border border-gold-500/30">
            <Users className="w-6 h-6 text-gold-400" />
          </div>
        </div>

        {/* Count and label */}
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <AnimatePresence mode="popLayout">
              <motion.span
                key={displayCount}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="text-2xl font-bold bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent"
              >
                {formattedCount}
              </motion.span>
            </AnimatePresence>

            {/* Live pulse */}
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
          </div>
          <p className="text-sm text-dark-400">users online now</p>
        </div>

        {/* Zap icon for energy */}
        <motion.div
          animate={{ rotate: [0, 5, -5, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="text-gold-500/50"
        >
          <Zap className="w-5 h-5" />
        </motion.div>
      </div>
    </motion.div>
  )
}

export default OnlineUsersCounter
