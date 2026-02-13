import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  TrendingUp,
  Trophy,
  Star,
  Gamepad2,
  Calendar,
  Users,
  AlertCircle,
  X,
  ExternalLink,
  ChevronRight,
  Sparkles,
} from 'lucide-react'
import { useNotificationStore, Notification, NotificationType } from '@/stores/notificationStore'
import { cn } from '@/lib/utils'

const NOTIFICATION_CONFIG: Record<
  NotificationType,
  {
    icon: typeof TrendingUp
    gradient: string
    glow: string
    accent: string
  }
> = {
  karma_update: {
    icon: TrendingUp,
    gradient: 'from-emerald-500 to-teal-600',
    glow: 'shadow-[0_0_30px_rgba(16,185,129,0.4)]',
    accent: 'text-emerald-400',
  },
  achievement_unlocked: {
    icon: Trophy,
    gradient: 'from-gold-400 to-amber-600',
    glow: 'shadow-[0_0_30px_rgba(234,179,8,0.5)]',
    accent: 'text-gold-400',
  },
  tier_promotion: {
    icon: Star,
    gradient: 'from-purple-500 to-violet-600',
    glow: 'shadow-[0_0_30px_rgba(139,92,246,0.4)]',
    accent: 'text-purple-400',
  },
  game_reminder: {
    icon: Gamepad2,
    gradient: 'from-sky-500 to-blue-600',
    glow: 'shadow-[0_0_30px_rgba(14,165,233,0.4)]',
    accent: 'text-sky-400',
  },
  event_reminder: {
    icon: Calendar,
    gradient: 'from-orange-500 to-red-500',
    glow: 'shadow-[0_0_30px_rgba(249,115,22,0.4)]',
    accent: 'text-orange-400',
  },
  match_ready: {
    icon: Users,
    gradient: 'from-green-500 to-emerald-600',
    glow: 'shadow-[0_0_30px_rgba(34,197,94,0.4)]',
    accent: 'text-green-400',
  },
  system_alert: {
    icon: AlertCircle,
    gradient: 'from-blue-500 to-indigo-600',
    glow: 'shadow-[0_0_30px_rgba(59,130,246,0.4)]',
    accent: 'text-blue-400',
  },
  penalty: {
    icon: AlertCircle,
    gradient: 'from-rose-500 to-red-600',
    glow: 'shadow-[0_0_30px_rgba(244,63,94,0.4)]',
    accent: 'text-rose-400',
  },
}

interface ToastAction {
  label: string
  onClick: () => void
  variant?: 'primary' | 'secondary'
}

interface ToastNotification extends Notification {
  actions?: ToastAction[]
  duration?: number
}

interface NotificationToastProps {
  notification: ToastNotification
  onDismiss: (id: string) => void
  index: number
}

function SingleToast({ notification, onDismiss, index }: NotificationToastProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [progress, setProgress] = useState(100)
  const duration = notification.duration || 5000

  const config = NOTIFICATION_CONFIG[notification.type] || NOTIFICATION_CONFIG.system_alert
  const Icon = config.icon

  useEffect(() => {
    if (isHovered) return

    const interval = setInterval(() => {
      setProgress((prev) => {
        const next = prev - 100 / (duration / 50)
        if (next <= 0) {
          onDismiss(notification.id)
          return 0
        }
        return next
      })
    }, 50)

    return () => clearInterval(interval)
  }, [isHovered, duration, notification.id, onDismiss])

  const handleActionClick = (action: ToastAction) => {
    action.onClick()
    onDismiss(notification.id)
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 400, scale: 0.8 }}
      animate={{
        opacity: 1,
        x: 0,
        scale: 1,
        y: index * 10,
      }}
      exit={{
        opacity: 0,
        x: 400,
        scale: 0.8,
        transition: { duration: 0.3, ease: 'easeIn' }
      }}
      transition={{
        type: 'spring',
        stiffness: 400,
        damping: 30,
        mass: 1,
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        'relative w-[380px] overflow-hidden rounded-2xl',
        'bg-dark-900/95 backdrop-blur-xl',
        'border border-dark-700/50',
        config.glow,
        'cursor-pointer group'
      )}
      style={{ zIndex: 100 - index }}
    >
      {/* Animated gradient border */}
      <div className="absolute inset-0 rounded-2xl p-[1px] overflow-hidden">
        <motion.div
          className={cn(
            'absolute inset-0 bg-gradient-to-r opacity-60',
            config.gradient
          )}
          animate={{
            backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'],
          }}
          transition={{
            duration: 3,
            repeat: Infinity,
            ease: 'linear',
          }}
          style={{ backgroundSize: '200% 200%' }}
        />
      </div>

      {/* Content container */}
      <div className="relative bg-dark-900/98 m-[1px] rounded-2xl overflow-hidden">
        {/* Top accent line */}
        <motion.div
          className={cn('absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r', config.gradient)}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        />

        {/* Main content */}
        <div className="p-4">
          <div className="flex gap-4">
            {/* Icon container with glow */}
            <div className="relative flex-shrink-0">
              <motion.div
                className={cn(
                  'w-12 h-12 rounded-xl flex items-center justify-center',
                  'bg-gradient-to-br',
                  config.gradient
                )}
                animate={isHovered ? { scale: [1, 1.1, 1] } : {}}
                transition={{ duration: 0.3 }}
              >
                <Icon size={24} className="text-white" />
              </motion.div>
              {/* Sparkle effect for achievements */}
              {notification.type === 'achievement_unlocked' && (
                <motion.div
                  className="absolute -top-1 -right-1"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
                >
                  <Sparkles size={16} className="text-gold-400" />
                </motion.div>
              )}
            </div>

            {/* Text content */}
            <div className="flex-1 min-w-0 pr-8">
              <motion.h4
                className="font-semibold text-white text-sm leading-tight"
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
              >
                {notification.title}
              </motion.h4>
              <motion.p
                className="text-dark-300 text-sm mt-1 line-clamp-2"
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
              >
                {notification.message}
              </motion.p>

              {/* Metadata display */}
              {notification.metadata && (
                <motion.div
                  className="flex items-center gap-2 mt-2"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.3 }}
                >
                  {typeof notification.metadata.amount === 'number' && (
                    <span className={cn('text-sm font-bold', config.accent)}>
                      {notification.metadata.amount > 0 ? '+' : ''}
                      {notification.metadata.amount}
                    </span>
                  )}
                  {typeof notification.metadata.badge === 'string' && (
                    <span className="text-lg">{notification.metadata.badge}</span>
                  )}
                </motion.div>
              )}

              {/* Action buttons */}
              {notification.actions && notification.actions.length > 0 && (
                <motion.div
                  className="flex items-center gap-2 mt-3"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                >
                  {notification.actions.map((action, i) => (
                    <motion.button
                      key={i}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleActionClick(action)
                      }}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5',
                        action.variant === 'primary'
                          ? cn('bg-gradient-to-r text-white', config.gradient)
                          : 'bg-dark-700/80 text-dark-200 hover:bg-dark-600 hover:text-white'
                      )}
                    >
                      {action.label}
                      {action.variant === 'primary' ? (
                        <ChevronRight size={14} />
                      ) : (
                        <ExternalLink size={12} />
                      )}
                    </motion.button>
                  ))}
                </motion.div>
              )}
            </div>

            {/* Close button */}
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              whileHover={{ scale: 1.1, rotate: 90 }}
              whileTap={{ scale: 0.9 }}
              onClick={(e) => {
                e.stopPropagation()
                onDismiss(notification.id)
              }}
              className="absolute top-3 right-3 p-1.5 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700/80 transition-colors"
            >
              <X size={16} />
            </motion.button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-1 bg-dark-800/50">
          <motion.div
            className={cn('h-full bg-gradient-to-r', config.gradient)}
            initial={{ width: '100%' }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.05, ease: 'linear' }}
          />
        </div>
      </div>
    </motion.div>
  )
}

// Toast container component
export function NotificationToastContainer() {
  const { toasts, removeToast, markAsRead } = useNotificationStore()

  const handleDismiss = useCallback((id: string) => {
    removeToast(id)
    markAsRead(id)
  }, [removeToast, markAsRead])

  return (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-3 pointer-events-none">
      <AnimatePresence mode="popLayout">
        {toasts.map((toast, index) => (
          <div key={toast.id} className="pointer-events-auto">
            <SingleToast
              notification={toast}
              onDismiss={handleDismiss}
              index={index}
            />
          </div>
        ))}
      </AnimatePresence>
    </div>
  )
}

// Hook to trigger toast notifications
export function useToast() {
  const { addToast } = useNotificationStore()

  const showToast = useCallback((notification: Omit<ToastNotification, 'id' | 'read' | 'createdAt'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    addToast({
      ...notification,
      id,
      read: false,
      createdAt: new Date().toISOString(),
    })
    return id
  }, [addToast])

  return { showToast }
}

export default NotificationToastContainer
