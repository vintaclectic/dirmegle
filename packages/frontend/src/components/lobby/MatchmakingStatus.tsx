import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Loader2, Users, Clock, Sparkles, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { playQueuePulse } from '@/lib/sounds'

export interface QueueStatus {
  position: number
  estimatedWait: number // in seconds
  playersInQueue: number
}

export interface MatchmakingStatusProps {
  isQueuing: boolean
  queueStatus: QueueStatus | null
  onCancel: () => void
  className?: string
}

export function MatchmakingStatus({
  isQueuing,
  queueStatus,
  onCancel,
  className,
}: MatchmakingStatusProps) {
  const [elapsedTime, setElapsedTime] = useState(0)
  const [dots, setDots] = useState('')

  // Lock body scroll when modal opens - don't force scroll position
  useEffect(() => {
    if (isQueuing) {
      // Lock body scroll to prevent background scrolling
      const scrollY = window.scrollY
      document.body.style.position = 'fixed'
      document.body.style.top = `-${scrollY}px`
      document.body.style.left = '0'
      document.body.style.right = '0'
      document.body.style.overflow = 'hidden'
    } else {
      // Restore scroll position
      const scrollY = document.body.style.top
      document.body.style.position = ''
      document.body.style.top = ''
      document.body.style.left = ''
      document.body.style.right = ''
      document.body.style.overflow = ''
      if (scrollY) {
        window.scrollTo(0, parseInt(scrollY || '0', 10) * -1)
      }
    }

    return () => {
      document.body.style.position = ''
      document.body.style.top = ''
      document.body.style.left = ''
      document.body.style.right = ''
      document.body.style.overflow = ''
    }
  }, [isQueuing])

  // Elapsed time counter
  useEffect(() => {
    if (!isQueuing) {
      setElapsedTime(0)
      return
    }

    const interval = setInterval(() => {
      setElapsedTime((prev) => prev + 1)
    }, 1000)

    return () => clearInterval(interval)
  }, [isQueuing])

  // Animated dots
  useEffect(() => {
    if (!isQueuing) return

    const interval = setInterval(() => {
      setDots((prev) => (prev.length >= 3 ? '' : prev + '.'))
    }, 500)

    return () => clearInterval(interval)
  }, [isQueuing])

  // Queue waiting sound pulse — subtle audio feedback to keep user engaged
  useEffect(() => {
    if (!isQueuing) return

    // First pulse after 3 seconds, then every 4 seconds
    const timeout = setTimeout(() => {
      playQueuePulse()
    }, 3000)

    const interval = setInterval(() => {
      playQueuePulse()
    }, 4000)

    return () => {
      clearTimeout(timeout)
      clearInterval(interval)
    }
  }, [isQueuing])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <AnimatePresence>
      {isQueuing && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={cn(
            'fixed inset-0 z-[9999] flex items-center justify-center',
            'bg-dark-950/95 backdrop-blur-xl',
            className
          )}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100vw',
            height: '100vh',
            minHeight: '100vh',
            overflow: 'auto',
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 300, damping: 30 }}
            className="relative max-w-md w-full mx-4 my-auto"
          >
            {/* Main card */}
            <div className="relative p-8 rounded-3xl bg-dark-900 border border-dark-700 shadow-2xl">
              {/* Animated glow background */}
              <motion.div
                className="absolute inset-0 rounded-3xl opacity-30 blur-xl"
                animate={{
                  background: [
                    'radial-gradient(circle at 30% 50%, rgba(139, 92, 246, 0.3), transparent 50%)',
                    'radial-gradient(circle at 70% 50%, rgba(6, 182, 212, 0.3), transparent 50%)',
                    'radial-gradient(circle at 50% 30%, rgba(139, 92, 246, 0.3), transparent 50%)',
                    'radial-gradient(circle at 50% 70%, rgba(6, 182, 212, 0.3), transparent 50%)',
                    'radial-gradient(circle at 30% 50%, rgba(139, 92, 246, 0.3), transparent 50%)',
                  ],
                }}
                transition={{
                  duration: 4,
                  repeat: Infinity,
                  ease: 'linear',
                }}
              />

              {/* Content */}
              <div className="relative z-10 text-center">
                {/* Animated loader */}
                <div className="relative w-24 h-24 mx-auto mb-6">
                  {/* Outer ring */}
                  <motion.div
                    className="absolute inset-0 rounded-full border-4 border-primary-500/20"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
                  />

                  {/* Middle ring */}
                  <motion.div
                    className="absolute inset-2 rounded-full border-4 border-t-accent-500 border-r-accent-500/50 border-b-transparent border-l-transparent"
                    animate={{ rotate: -360 }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                  />

                  {/* Inner ring */}
                  <motion.div
                    className="absolute inset-4 rounded-full border-4 border-t-primary-500 border-r-transparent border-b-primary-500/50 border-l-transparent"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                  />

                  {/* Center icon */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <motion.div
                      animate={{ scale: [1, 1.1, 1] }}
                      transition={{ duration: 2, repeat: Infinity }}
                    >
                      <Sparkles className="w-8 h-8 text-primary-400" />
                    </motion.div>
                  </div>
                </div>

                {/* Title */}
                <h2 className="text-2xl font-bold text-white mb-2">
                  Finding Your Match{dots}
                </h2>

                <p className="text-dark-400 mb-6">
                  Searching for the perfect vibe match
                </p>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-4 mb-6">
                  {/* Elapsed time */}
                  <div className="p-3 rounded-xl bg-dark-800/50 border border-dark-700">
                    <Clock className="w-5 h-5 text-dark-400 mx-auto mb-1" />
                    <div className="text-lg font-bold text-white">
                      {formatTime(elapsedTime)}
                    </div>
                    <div className="text-xs text-dark-400">Elapsed</div>
                  </div>

                  {/* Queue position */}
                  <div className="p-3 rounded-xl bg-dark-800/50 border border-dark-700">
                    <Users className="w-5 h-5 text-primary-400 mx-auto mb-1" />
                    <div className="text-lg font-bold text-white">
                      #{queueStatus?.position || '-'}
                    </div>
                    <div className="text-xs text-dark-400">Position</div>
                  </div>

                  {/* Players in queue */}
                  <div className="p-3 rounded-xl bg-dark-800/50 border border-dark-700">
                    <Loader2 className="w-5 h-5 text-accent-400 mx-auto mb-1 animate-spin" />
                    <div className="text-lg font-bold text-white">
                      {queueStatus?.playersInQueue || '-'}
                    </div>
                    <div className="text-xs text-dark-400">Online</div>
                  </div>
                </div>

                {/* Estimated wait */}
                {queueStatus?.estimatedWait && (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-sm text-dark-400 mb-6"
                  >
                    Estimated wait:{' '}
                    <span className="text-primary-400 font-medium">
                      ~{Math.ceil(queueStatus.estimatedWait / 60)} min
                    </span>
                  </motion.p>
                )}

                {/* Cancel button */}
                <Button
                  variant="ghost"
                  onClick={onCancel}
                  leftIcon={<X size={18} />}
                  className="text-dark-400 hover:text-white"
                >
                  Cancel
                </Button>
              </div>
            </div>

            {/* Floating particles */}
            {[...Array(6)].map((_, i) => (
              <motion.div
                key={i}
                className="absolute w-2 h-2 rounded-full bg-primary-500/50"
                initial={{
                  x: Math.random() * 400 - 200,
                  y: Math.random() * 400 - 200,
                  opacity: 0,
                }}
                animate={{
                  x: Math.random() * 400 - 200,
                  y: Math.random() * 400 - 200,
                  opacity: [0, 1, 0],
                }}
                transition={{
                  duration: 3 + Math.random() * 2,
                  repeat: Infinity,
                  delay: i * 0.5,
                }}
              />
            ))}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default MatchmakingStatus
