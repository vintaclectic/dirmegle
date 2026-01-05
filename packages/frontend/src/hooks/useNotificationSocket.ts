import { useEffect, useCallback } from 'react'
import { useNotificationStore, NotificationType } from '@/stores/notificationStore'

interface SocketNotification {
  id: string
  type: NotificationType
  title: string
  message: string
  metadata?: Record<string, unknown>
}

/**
 * Hook to handle real-time notifications via WebSocket
 * Automatically shows toast notifications when new notifications arrive
 */
export function useNotificationSocket(socket: { on: (event: string, handler: (data: unknown) => void) => void; off: (event: string, handler: (data: unknown) => void) => void } | null) {
  const { addToast, fetchUnreadCount } = useNotificationStore()

  const handleNewNotification = useCallback((data: unknown) => {
    const notification = data as SocketNotification

    // Show toast notification
    addToast({
      id: notification.id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      metadata: notification.metadata,
      read: false,
      createdAt: new Date().toISOString(),
      duration: getNotificationDuration(notification.type),
      actions: getNotificationActions(notification),
    })

    // Refresh unread count
    fetchUnreadCount()
  }, [addToast, fetchUnreadCount])

  useEffect(() => {
    if (!socket) return

    socket.on('notification:new', handleNewNotification)

    return () => {
      socket.off('notification:new', handleNewNotification)
    }
  }, [socket, handleNewNotification])
}

/**
 * Get appropriate duration based on notification type
 */
function getNotificationDuration(type: NotificationType): number {
  switch (type) {
    case 'match_ready':
      return 10000 // 10 seconds for urgent
    case 'tier_promotion':
    case 'achievement_unlocked':
      return 8000 // 8 seconds for celebrations
    case 'penalty':
      return 12000 // 12 seconds for important warnings
    default:
      return 5000 // 5 seconds default
  }
}

/**
 * Get action buttons based on notification type
 */
function getNotificationActions(notification: SocketNotification): Array<{
  label: string
  onClick: () => void
  variant: 'primary' | 'secondary'
}> {
  switch (notification.type) {
    case 'match_ready':
      return [
        {
          label: 'Join Match',
          onClick: () => {
            window.location.href = `/match?id=${notification.metadata?.matchId || ''}`
          },
          variant: 'primary',
        },
      ]
    case 'game_reminder':
      return [
        {
          label: 'View Game',
          onClick: () => {
            window.location.href = '/lobby'
          },
          variant: 'primary',
        },
      ]
    case 'tier_promotion':
      return [
        {
          label: 'View Profile',
          onClick: () => {
            window.location.href = '/profile'
          },
          variant: 'primary',
        },
      ]
    default:
      return []
  }
}

/**
 * Demo function to trigger test notifications
 * Use this for testing the toast system
 */
export function useDemoNotifications() {
  const { addToast } = useNotificationStore()

  const triggerDemoNotification = useCallback((type: NotificationType) => {
    const demoNotifications: Record<NotificationType, Omit<SocketNotification, 'id'>> = {
      karma_update: {
        type: 'karma_update',
        title: 'Karma Boost!',
        message: 'You earned karma for a great conversation',
        metadata: { amount: 50 },
      },
      achievement_unlocked: {
        type: 'achievement_unlocked',
        title: 'Achievement Unlocked!',
        message: 'Social Butterfly - Connected with 100 people',
        metadata: { badge: '🦋', achievement: 'Social Butterfly' },
      },
      tier_promotion: {
        type: 'tier_promotion',
        title: 'Tier Promotion!',
        message: 'Congratulations! You\'ve reached Silver tier',
        metadata: { oldTier: 'bronze', newTier: 'silver' },
      },
      game_reminder: {
        type: 'game_reminder',
        title: 'Game Starting Soon',
        message: 'Trivia Night starts in 5 minutes!',
        metadata: { game: 'Trivia', startsIn: '5 minutes' },
      },
      event_reminder: {
        type: 'event_reminder',
        title: 'Event Reminder',
        message: 'Weekly Tournament begins tomorrow at 8 PM',
        metadata: { event: 'Weekly Tournament' },
      },
      match_ready: {
        type: 'match_ready',
        title: 'Match Found!',
        message: 'Your match is ready. Click to join now!',
        metadata: { matchId: 'demo-match-123', mode: 'solo' },
      },
      system_alert: {
        type: 'system_alert',
        title: 'System Update',
        message: 'New features have been added to improve your experience',
        metadata: { alertLevel: 'info' },
      },
      penalty: {
        type: 'penalty',
        title: 'Warning Received',
        message: 'Your behavior has been flagged. Please review community guidelines.',
        metadata: { severity: 'warning' },
      },
    }

    const demo = demoNotifications[type]
    const id = `demo-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`

    addToast({
      id,
      ...demo,
      read: false,
      createdAt: new Date().toISOString(),
      duration: getNotificationDuration(type),
      actions: getNotificationActions({ id, ...demo }),
    })

    return id
  }, [addToast])

  const triggerRandomDemo = useCallback(() => {
    const types: NotificationType[] = [
      'karma_update',
      'achievement_unlocked',
      'tier_promotion',
      'game_reminder',
      'match_ready',
    ]
    const randomType = types[Math.floor(Math.random() * types.length)]
    return triggerDemoNotification(randomType)
  }, [triggerDemoNotification])

  return { triggerDemoNotification, triggerRandomDemo }
}

export default useNotificationSocket
