import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { useUserStore } from './userStore'

export interface User {
  id: string
  username: string
  email: string
  avatarUrl?: string
  tier: 'newbie' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master' | 'legend'
  level: number
  xp: number
  karma: number
  createdAt: string
  sex?: 'male' | 'female'
  country?: string
  countryCode?: string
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
  register: (username: string, email: string, password: string, sex: 'male' | 'female', country: string, countryCode: string) => Promise<void>
  logout: () => void
  clearError: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,

      setUser: (user) => set({ user, isAuthenticated: !!user }),

      setToken: (token) => set({ token }),

      login: async (email, password) => {
        set({ isLoading: true, error: null })
        try {
          const apiUrl = import.meta.env.VITE_API_URL || ''
          const response = await fetch(`${apiUrl}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          })

          const data = await response.json()

          if (!response.ok || !data.success) {
            throw new Error(data.error?.message || data.message || 'Login failed')
          }

          // Map API response to store format
          const userData = data.data.user
          const karmaXP = userData.karmaXP || 0
          set({
            user: {
              id: userData.id,
              username: userData.username,
              email: userData.email,
              avatarUrl: userData.avatarUrl,
              tier: userData.tier || 'newbie',
              level: 1,
              xp: karmaXP,
              karma: karmaXP,
              createdAt: userData.createdAt || new Date().toISOString(),
              sex: userData.sex || undefined,
              country: userData.country || undefined,
              countryCode: userData.countryCode || undefined,
            },
            token: data.data.token,
            isAuthenticated: true,
            isLoading: false,
          })

          // Sync karma/XP from server to userStore (single source of truth for UI)
          useUserStore.getState().syncFromAuth(karmaXP, userData.tier)
        } catch (error) {
          set({
            error: error instanceof Error ? error.message : 'Login failed',
            isLoading: false,
          })
          throw error
        }
      },

      register: async (username, email, password, sex, country, countryCode) => {
        set({ isLoading: true, error: null })
        try {
          const apiUrl = import.meta.env.VITE_API_URL || ''
          const response = await fetch(`${apiUrl}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password, sex, country, countryCode }),
          })

          const data = await response.json()

          if (!response.ok || !data.success) {
            throw new Error(data.error?.message || data.message || 'Registration failed')
          }

          // Map API response to store format
          const userData = data.data.user
          const karmaXP = userData.karmaXP || 0
          set({
            user: {
              id: userData.id,
              username: userData.username,
              email: userData.email,
              avatarUrl: userData.avatarUrl,
              tier: userData.tier || 'newbie',
              level: 1,
              xp: karmaXP,
              karma: karmaXP,
              createdAt: userData.createdAt || new Date().toISOString(),
              sex: userData.sex || undefined,
              country: userData.country || undefined,
              countryCode: userData.countryCode || undefined,
            },
            token: data.data.token,
            isAuthenticated: true,
            isLoading: false,
          })

          // Sync karma/XP from server to userStore (single source of truth for UI)
          useUserStore.getState().syncFromAuth(karmaXP, userData.tier)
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
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
)

export default useAuthStore
