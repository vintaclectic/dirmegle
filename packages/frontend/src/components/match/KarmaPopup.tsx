import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Star, Sparkles, TrendingUp, Award } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useUserStore } from '@/stores/userStore'

export interface KarmaEvent {
  id: string
  amount: number
  reason: string
  type: 'xp' | 'karma' | 'achievement' | 'level'
}

export interface KarmaPopupProps {
  events: KarmaEvent[]
  onDismiss: (id: string) => void
  className?: string
}

export function KarmaPopup({
  events,
  onDismiss,
  className,
}: KarmaPopupProps) {
  return (
    <div
      className={cn(
        'fixed top-24 right-4 z-50 flex flex-col gap-2',
        className
      )}
    >
      <AnimatePresence>
        {events.map((event) => (
          <KarmaNotification
            key={event.id}
            event={event}
            onDismiss={() => onDismiss(event.id)}
          />
        ))}
      </AnimatePresence>
    </div>
  )
}

interface KarmaNotificationProps {
  event: KarmaEvent
  onDismiss: () => void
}

function KarmaNotification({ event, onDismiss }: KarmaNotificationProps) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 3000)
    return () => clearTimeout(timer)
  }, [onDismiss])

  const config = {
    xp: {
      icon: Star,
      color: 'text-primary-400',
      bg: 'bg-primary-500/20',
      border: 'border-primary-500/30',
      label: 'XP',
    },
    karma: {
      icon: Sparkles,
      color: 'text-accent-400',
      bg: 'bg-accent-500/20',
      border: 'border-accent-500/30',
      label: 'Karma',
    },
    achievement: {
      icon: Award,
      color: 'text-amber-400',
      bg: 'bg-amber-500/20',
      border: 'border-amber-500/30',
      label: '',
    },
    level: {
      icon: TrendingUp,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/20',
      border: 'border-emerald-500/30',
      label: 'Level Up!',
    },
  }

  const { icon: Icon, color, bg, border, label } = config[event.type]

  return (
    <motion.div
      initial={{ x: 100, opacity: 0, scale: 0.8 }}
      animate={{ x: 0, opacity: 1, scale: 1 }}
      exit={{ x: 100, opacity: 0, scale: 0.8 }}
      whileHover={{ scale: 1.02 }}
      onClick={onDismiss}
      className={cn(
        'flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer',
        'border backdrop-blur-xl shadow-lg',
        bg,
        border
      )}
    >
      {/* Icon */}
      <motion.div
        animate={{
          rotate: [0, -10, 10, -10, 10, 0],
          scale: [1, 1.2, 1],
        }}
        transition={{ duration: 0.5 }}
        className={cn('w-10 h-10 rounded-lg flex items-center justify-center', bg)}
      >
        <Icon className={cn('w-5 h-5', color)} />
      </motion.div>

      {/* Content */}
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <span className={cn('text-lg font-bold', color)}>
            {event.amount > 0 ? '+' : ''}
            {event.amount} {label}
          </span>
        </div>
        <p className="text-sm text-dark-300">{event.reason}</p>
      </div>

      {/* Sparkle effects */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-xl">
        {[...Array(5)].map((_, i) => (
          <motion.div
            key={i}
            className={cn('absolute w-1 h-1 rounded-full', color.replace('text', 'bg'))}
            initial={{
              x: '50%',
              y: '50%',
              opacity: 0,
            }}
            animate={{
              x: `${Math.random() * 100}%`,
              y: `${Math.random() * 100}%`,
              opacity: [0, 1, 0],
            }}
            transition={{
              duration: 1,
              delay: i * 0.1,
            }}
          />
        ))}
      </div>
    </motion.div>
  )
}

// Hook for managing karma popups
// Also persists XP/karma changes to the user store so progress bars update
export function useKarmaPopups() {
  const [events, setEvents] = useState<KarmaEvent[]>([])
  const userStoreAddXP = useUserStore((s) => s.addXP)
  const userStoreAddKarma = useUserStore((s) => s.addKarma)
  const userStoreRemoveKarma = useUserStore((s) => s.removeKarma)

  const addEvent = (event: Omit<KarmaEvent, 'id'>) => {
    const id = Math.random().toString(36).substring(2, 9)
    setEvents((prev) => [...prev, { ...event, id }])
  }

  const dismissEvent = (id: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== id))
  }

  const addXP = (amount: number, reason: string) => {
    addEvent({ amount, reason, type: 'xp' })
    // Persist to user store so Lobby XP progress bar updates
    userStoreAddXP(amount)
  }

  const addKarma = (amount: number, reason: string) => {
    addEvent({ amount, reason, type: 'karma' })
    // Persist to user store so Lobby karma display updates
    if (amount >= 0) {
      userStoreAddKarma(amount)
    } else {
      userStoreRemoveKarma(Math.abs(amount))
    }
  }

  const addAchievement = (name: string) => {
    addEvent({ amount: 0, reason: name, type: 'achievement' })
  }

  const addLevelUp = (level: number) => {
    addEvent({ amount: level, reason: `You reached level ${level}!`, type: 'level' })
  }

  return {
    events,
    addEvent,
    dismissEvent,
    addXP,
    addKarma,
    addAchievement,
    addLevelUp,
  }
}

export default KarmaPopup
