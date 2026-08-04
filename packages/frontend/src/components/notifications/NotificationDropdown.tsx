import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bell,
  TrendingUp,
  Trophy,
  Star,
  Gamepad2,
  Calendar,
  Users,
  AlertCircle,
  Check,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import { useNotificationStore, NotificationType } from '@/stores/notificationStore'
import { useAuthStore } from '@/stores/authStore'
import { useDemoNotifications } from '@/hooks/useNotificationSocket'
import { cn } from '@/lib/utils'

const NOTIFICATION_ICONS: Record<NotificationType, typeof TrendingUp> = {
  karma_update: TrendingUp,
  achievement_unlocked: Trophy,
  tier_promotion: Star,
  game_reminder: Gamepad2,
  event_reminder: Calendar,
  match_ready: Users,
  system_alert: AlertCircle,
  penalty: AlertCircle,
}

const NOTIFICATION_COLORS: Record<NotificationType, string> = {
  karma_update: 'text-emerald-400',
  achievement_unlocked: 'text-gold-400',
  tier_promotion: 'text-purple-400',
  game_reminder: 'text-sky-400',
  event_reminder: 'text-orange-400',
  match_ready: 'text-green-400',
  system_alert: 'text-blue-400',
  penalty: 'text-rose-400',
}

function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString()
}

export function NotificationDropdown() {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const {
    notifications,
    unreadCount,
    isLoading,
    fetchNotifications,
    fetchUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
  } = useNotificationStore()
  const { triggerRandomDemo } = useDemoNotifications()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  // Fetch notifications on mount and periodically — only when authenticated
  useEffect(() => {
    if (!isAuthenticated) return
    fetchUnreadCount()
    const interval = setInterval(fetchUnreadCount, 30000) // Every 30s
    return () => clearInterval(interval)
  }, [fetchUnreadCount, isAuthenticated])

  // Fetch full list when dropdown opens
  useEffect(() => {
    if (isOpen) {
      fetchNotifications()
    }
  }, [isOpen, fetchNotifications])

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div ref={dropdownRef} className="relative">
      {/* Bell Button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg text-dark-400 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center text-[10px] font-bold bg-gold-500 text-dark-950 rounded-full px-1">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </motion.button>

      {/* Dropdown Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2 w-80 max-h-[480px] bg-dark-900/95 backdrop-blur-xl border border-dark-700 rounded-xl shadow-xl overflow-hidden z-50"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-dark-700">
              <h3 className="text-sm font-semibold text-white">Notifications</h3>
              <div className="flex items-center gap-2">
                {/* Demo button for testing */}
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    triggerRandomDemo()
                  }}
                  className="p-1 text-dark-400 hover:text-gold-400 transition-colors"
                  title="Test notification"
                >
                  <Zap size={14} />
                </button>
                {unreadCount > 0 && (
                  <button
                    onClick={() => markAllAsRead()}
                    className="text-xs text-gold-400 hover:text-gold-300 transition-colors"
                  >
                    Mark all read
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    onClick={() => clearAll()}
                    className="p-1 text-dark-400 hover:text-rose-400 transition-colors"
                    title="Clear all"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Notification List */}
            <div className="max-h-[380px] overflow-y-auto">
              {isLoading && notifications.length === 0 ? (
                <div className="flex items-center justify-center py-8">
                  <div className="w-6 h-6 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-dark-400">
                  <Bell size={32} className="mb-2 opacity-50" />
                  <p className="text-sm">No notifications yet</p>
                </div>
              ) : (
                <div className="divide-y divide-dark-800">
                  {notifications.map((notification) => {
                    const Icon = NOTIFICATION_ICONS[notification.type] || AlertCircle
                    const iconColor = NOTIFICATION_COLORS[notification.type] || 'text-dark-400'

                    return (
                      <motion.div
                        key={notification.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className={cn(
                          'relative group px-4 py-3 hover:bg-dark-800/50 transition-colors',
                          !notification.read && 'bg-gold-500/5'
                        )}
                      >
                        <div className="flex gap-3">
                          <div
                            className={cn(
                              'flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center bg-dark-800',
                              iconColor
                            )}
                          >
                            <Icon size={16} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-white truncate">
                              {notification.title}
                            </p>
                            <p className="text-xs text-dark-400 line-clamp-2 mt-0.5">
                              {notification.message}
                            </p>
                            <p className="text-[10px] text-dark-500 mt-1">
                              {formatTimeAgo(notification.createdAt)}
                            </p>
                          </div>
                          {!notification.read && (
                            <div className="flex-shrink-0 w-2 h-2 mt-2 bg-gold-500 rounded-full" />
                          )}
                        </div>

                        {/* Hover Actions */}
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center gap-1">
                          {!notification.read && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                markAsRead(notification.id)
                              }}
                              className="p-1.5 rounded-md bg-dark-700 hover:bg-dark-600 text-dark-300 hover:text-emerald-400 transition-colors"
                              title="Mark as read"
                            >
                              <Check size={12} />
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              deleteNotification(notification.id)
                            }}
                            className="p-1.5 rounded-md bg-dark-700 hover:bg-dark-600 text-dark-300 hover:text-rose-400 transition-colors"
                            title="Delete"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </motion.div>
                    )
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default NotificationDropdown
