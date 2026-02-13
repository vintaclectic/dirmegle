import { create } from 'zustand'
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware'
import { Preferences } from '@capacitor/preferences'

// Capacitor Preferences storage adapter for Zustand
const capacitorStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const { value } = await Preferences.get({ key: name })
    return value
  },
  setItem: async (name: string, value: string): Promise<void> => {
    await Preferences.set({ key: name, value })
  },
  removeItem: async (name: string): Promise<void> => {
    await Preferences.remove({ key: name })
  },
}

export interface User {
  id: string
  username: string
  email: string
  avatarUrl?: string
  tier: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master' | 'legend'
  level: number
  xp: number
  karma: number
  createdAt: string
}

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null

  // Actions
  setUser: (user: User | null) => void
  setToken: (token: string | null) => void
  login: (email: string, password: string) => Promise<void>
  register: (username: string, email: string, password: string) => Promise<void>
  logout: () => void
  clearError: () => void
  restoreSession: () => Promise<void>
}

const API_URL = import.meta.env.VITE_API_URL || 'http://192.168.1.131:4500'

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      setUser: (user) => set({ user, isAuthenticated: !!user }),

      setToken: (token) => set({ token }),

      restoreSession: async () => {
        const { token } = get()
        if (!token) return

        try {
          const response = await fetch(`${API_URL}/api/users/me`, {
            headers: { Authorization: `Bearer ${token}` },
          })

          if (response.ok) {
            const data = await response.json()
            if (data.success && data.data) {
              set({
                user: {
                  id: data.data.id,
                  username: data.data.username,
                  email: data.data.email,
                  avatarUrl: data.data.avatarUrl,
                  tier: data.data.tier || 'bronze',
                  level: 1,
                  xp: data.data.karmaXP || 0,
                  karma: data.data.karmaXP || 0,
                  createdAt: data.data.createdAt || new Date().toISOString(),
                },
                isAuthenticated: true,
              })
            }
          } else {
            // Token invalid, clear session
            set({ user: null, token: null, isAuthenticated: false })
          }
        } catch {
          // Network error, keep existing session
        }
      },

      login: async (email, password) => {
        set({ isLoading: true, error: null })
        try {
          const response = await fetch(`${API_URL}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          })

          const data = await response.json()

          if (!response.ok || !data.success) {
            throw new Error(data.error?.message || data.message || 'Login failed')
          }

          const userData = data.data.user
          set({
            user: {
              id: userData.id,
              username: userData.username,
              email: userData.email,
              avatarUrl: userData.avatarUrl,
              tier: userData.tier || 'bronze',
              level: 1,
              xp: userData.karmaXP || 0,
              karma: userData.karmaXP || 0,
              createdAt: userData.createdAt || new Date().toISOString(),
            },
            token: data.data.token,
            isAuthenticated: true,
            isLoading: false,
          })
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Login failed',
            isLoading: false,
          })
          throw error
        }
      },

      register: async (username, email, password) => {
        set({ isLoading: true, error: null })
        try {
          const response = await fetch(`${API_URL}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password }),
          })

          const data = await response.json()

          if (!response.ok || !data.success) {
            throw new Error(data.error?.message || data.message || 'Registration failed')
          }

          const userData = data.data.user
          set({
            user: {
              id: userData.id,
              username: userData.username,
              email: userData.email,
              avatarUrl: userData.avatarUrl,
              tier: userData.tier || 'bronze',
              level: 1,
              xp: userData.karmaXP || 0,
              karma: userData.karmaXP || 0,
              createdAt: userData.createdAt || new Date().toISOString(),
            },
            token: data.data.token,
            isAuthenticated: true,
            isLoading: false,
          })
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Registration failed',
            isLoading: false,
          })
          throw error
        }
      },

      logout: () => {
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          error: null,
        })
      },

      clearError: () => set({ error: null }),
    }),
    {
      name: 'dirmegle-auth',
      storage: createJSONStorage(() => capacitorStorage),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)

export default useAuthStore
