import { create } from 'zustand'

export type NotificationType =
  | 'karma_update'
  | 'achievement_unlocked'
  | 'tier_promotion'
  | 'game_reminder'
  | 'event_reminder'
  | 'match_ready'
  | 'system_alert'
  | 'penalty'

export interface Notification {
  id: string
  type: NotificationType
  title: string
  message: string
  metadata?: Record<string, unknown>
  read: boolean
  createdAt: string
}

export interface ToastNotification extends Notification {
  actions?: Array<{
    label: string
    onClick: () => void
    variant?: 'primary' | 'secondary'
  }>
  duration?: number
}

interface NotificationState {
  notifications: Notification[]
  toasts: ToastNotification[]
  unreadCount: number
  isLoading: boolean
  error: string | null

  // Actions
  fetchNotifications: () => Promise<void>
  fetchUnreadCount: () => Promise<void>
  markAsRead: (id: string) => Promise<void>
  markAllAsRead: () => Promise<void>
  deleteNotification: (id: string) => Promise<void>
  clearAll: () => Promise<void>
  addNotification: (notification: Notification) => void

  // Toast actions
  addToast: (toast: ToastNotification) => void
  removeToast: (id: string) => void
  clearToasts: () => void
}

// Once an API call returns 401, stop all future notification fetches
// (avoids console spam when token is expired but still stored)
let notificationAuthFailed = false

const getAuthToken = (): string => {
  const authData = localStorage.getItem('dirmegle-auth')
  if (!authData) return ''
  try {
    const parsed = JSON.parse(authData)
    return parsed.state?.token || ''
  } catch {
    return authData
  }
}

export const useNotificationStore = create<NotificationState>()((set, get) => ({
  notifications: [],
  toasts: [],
  unreadCount: 0,
  isLoading: false,
  error: null,

  fetchNotifications: async () => {
    const token = getAuthToken()
    if (!token || notificationAuthFailed) return

    set({ isLoading: true, error: null })
    try {
      const apiUrl = import.meta.env.VITE_API_URL || ''
      const response = await fetch(`${apiUrl}/notifications?limit=50`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (response.status === 401 || response.status === 403) {
        set({ isLoading: false })
        notificationAuthFailed = true
        return
      }

      const data = await response.json()
      if (!response.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to fetch notifications')
      }

      set({
        notifications: data.data.notifications,
        unreadCount: data.data.notifications.filter((n: Notification) => !n.read).length,
        isLoading: false,
      })
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch notifications',
        isLoading: false,
      })
    }
  },

  fetchUnreadCount: async () => {
    const token = getAuthToken()
    if (!token || notificationAuthFailed) return

    try {
      const apiUrl = import.meta.env.VITE_API_URL || ''
      const response = await fetch(`${apiUrl}/notifications/unread-count`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      // Token expired/invalid for this endpoint — stop future polls
      if (response.status === 401 || response.status === 403) {
        notificationAuthFailed = true
        return
      }

      const data = await response.json()
      if (response.ok && data.success) {
        set({ unreadCount: data.data.count })
      }
    } catch {
      // Silent fail for unread count
    }
  },

  markAsRead: async (id: string) => {
    const token = getAuthToken()
    if (!token) return

    try {
      const apiUrl = import.meta.env.VITE_API_URL || ''
      const response = await fetch(`${apiUrl}/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      })

      if (response.ok) {
        set((state) => ({
          notifications: state.notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
          unreadCount: Math.max(0, state.unreadCount - 1),
        }))
      }
    } catch {
      // Silent fail
    }
  },

  markAllAsRead: async () => {
    const token = getAuthToken()
    if (!token) return

    try {
      const apiUrl = import.meta.env.VITE_API_URL || ''
      const response = await fetch(`${apiUrl}/notifications/read-all`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      })

      if (response.ok) {
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
          unreadCount: 0,
        }))
      }
    } catch {
      // Silent fail
    }
  },

  deleteNotification: async (id: string) => {
    const token = getAuthToken()
    if (!token) return

    try {
      const apiUrl = import.meta.env.VITE_API_URL || ''
      const response = await fetch(`${apiUrl}/notifications/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })

      if (response.ok) {
        const notification = get().notifications.find((n) => n.id === id)
        set((state) => ({
          notifications: state.notifications.filter((n) => n.id !== id),
          unreadCount: notification && !notification.read
            ? Math.max(0, state.unreadCount - 1)
            : state.unreadCount,
        }))
      }
    } catch {
      // Silent fail
    }
  },

  clearAll: async () => {
    const token = getAuthToken()
    if (!token) return

    try {
      const apiUrl = import.meta.env.VITE_API_URL || ''
      const response = await fetch(`${apiUrl}/notifications/clear`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })

      if (response.ok) {
        set({ notifications: [], unreadCount: 0 })
      }
    } catch {
      // Silent fail
    }
  },

  addNotification: (notification: Notification) => {
    set((state) => ({
      notifications: [notification, ...state.notifications],
      unreadCount: notification.read ? state.unreadCount : state.unreadCount + 1,
    }))
  },

  // Toast actions
  addToast: (toast: ToastNotification) => {
    set((state) => ({
      toasts: [...state.toasts, toast].slice(-5), // Keep max 5 toasts
    }))
    // Also add to notifications list
    get().addNotification(toast)
  },

  removeToast: (id: string) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }))
  },

  clearToasts: () => {
    set({ toasts: [] })
  },
}))

export default useNotificationStore
