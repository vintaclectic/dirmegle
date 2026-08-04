import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { TierType } from '@/lib/utils'

export interface UserStats {
  totalMatches: number
  totalDuration: number // in seconds
  positiveRatings: number
  negativeRatings: number
  averageMatchDuration: number
  longestStreak: number
  currentStreak: number
  gamesPlayed: number
  gamesWon: number
}

export interface Achievement {
  id: string
  name: string
  description: string
  icon: string
  unlockedAt?: number
  progress?: number
  maxProgress?: number
}

export interface Cosmetic {
  id: string
  name: string
  type: 'avatar_frame' | 'badge' | 'effect' | 'theme'
  rarity: 'common' | 'rare' | 'epic' | 'legendary'
  equipped: boolean
  unlockedAt: number
}

export interface SessionActivity {
  matches: number
  timeConnected: number // seconds
  xpEarned: number
  karmaEarned: number
  date: string // ISO date string (YYYY-MM-DD)
}

interface UserState {
  // Profile
  karma: number
  level: number
  xp: number
  xpToNextLevel: number
  tier: TierType

  // Stats
  stats: UserStats

  // Session activity tracking (resets daily)
  sessionActivity: SessionActivity

  // Collections
  achievements: Achievement[]
  cosmetics: Cosmetic[]

  // Preferences
  preferredInterests: string[]
  blockedUsers: string[]
  settings: {
    autoMuteOnJoin: boolean
    autoVideoOffOnJoin: boolean
    notificationsEnabled: boolean
    soundEnabled: boolean
    lowBandwidthMode: boolean
  }

  // Actions
  addKarma: (amount: number) => void
  removeKarma: (amount: number) => void
  addXP: (amount: number) => void
  updateStats: (updates: Partial<UserStats>) => void
  recordMatchCompleted: (durationSeconds: number) => void
  recordSessionTime: (seconds: number) => void
  syncFromAuth: (karmaXP: number, tier?: string) => void
  unlockAchievement: (achievement: Achievement) => void
  addCosmetic: (cosmetic: Cosmetic) => void
  equipCosmetic: (cosmeticId: string) => void
  setPreferredInterests: (interests: string[]) => void
  blockUser: (userId: string) => void
  unblockUser: (userId: string) => void
  updateSettings: (settings: Partial<UserState['settings']>) => void
  setProfile: (profile: Partial<Pick<UserState, 'karma' | 'level' | 'xp' | 'xpToNextLevel' | 'tier'>>) => void
}

const XP_PER_LEVEL = [
  0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, // 1-10
  4000, 5000, 6200, 7600, 9200, 11000, 13000, 15200, 17600, 20200, // 11-20
  23000, 26000, 29200, 32600, 36200, 40000, 44000, 48200, 52600, 57200, // 21-30
]

const TIER_THRESHOLDS: Record<TierType, number> = {
  newbie: 0,
  bronze: 100,
  silver: 500,
  gold: 2000,
  platinum: 5000,
  diamond: 10000,
  master: 20000,
  legend: 50000,
}

function calculateTier(karma: number): TierType {
  const tiers: TierType[] = ['legend', 'master', 'diamond', 'platinum', 'gold', 'silver', 'bronze', 'newbie']
  for (const tier of tiers) {
    if (karma >= TIER_THRESHOLDS[tier]) {
      return tier
    }
  }
  return 'newbie'
}

function getXPForLevel(level: number): number {
  if (level <= 0) return 0
  if (level > XP_PER_LEVEL.length) {
    return XP_PER_LEVEL[XP_PER_LEVEL.length - 1] + (level - XP_PER_LEVEL.length) * 5000
  }
  return XP_PER_LEVEL[level - 1]
}

function getTodayStr(): string {
  return new Date().toISOString().split('T')[0]
}

function getOrResetSession(current: SessionActivity): SessionActivity {
  const today = getTodayStr()
  if (current.date !== today) {
    return { matches: 0, timeConnected: 0, xpEarned: 0, karmaEarned: 0, date: today }
  }
  return current
}

export const useUserStore = create<UserState>()(
  persist(
    (set, get) => ({
      karma: 0,
      level: 1,
      xp: 0,
      xpToNextLevel: 100,
      tier: 'newbie',

      stats: {
        totalMatches: 0,
        totalDuration: 0,
        positiveRatings: 0,
        negativeRatings: 0,
        averageMatchDuration: 0,
        longestStreak: 0,
        currentStreak: 0,
        gamesPlayed: 0,
        gamesWon: 0,
      },

      sessionActivity: {
        matches: 0,
        timeConnected: 0,
        xpEarned: 0,
        karmaEarned: 0,
        date: getTodayStr(),
      },

      achievements: [],
      cosmetics: [],
      preferredInterests: [],
      blockedUsers: [],

      settings: {
        autoMuteOnJoin: false,
        autoVideoOffOnJoin: false,
        notificationsEnabled: true,
        soundEnabled: true,
        lowBandwidthMode: false,
      },

      addKarma: (amount) => {
        const newKarma = get().karma + amount
        const newTier = calculateTier(newKarma)
        const session = getOrResetSession(get().sessionActivity)
        set({
          karma: newKarma,
          tier: newTier,
          sessionActivity: { ...session, karmaEarned: session.karmaEarned + amount },
        })
      },

      removeKarma: (amount) => {
        const newKarma = Math.max(0, get().karma - amount)
        const newTier = calculateTier(newKarma)
        const session = getOrResetSession(get().sessionActivity)
        set({
          karma: newKarma,
          tier: newTier,
          sessionActivity: { ...session, karmaEarned: session.karmaEarned - amount },
        })
      },

      addXP: (amount) => {
        let { xp, level, xpToNextLevel } = get()
        xp += amount

        // Level up check
        while (xp >= xpToNextLevel) {
          xp -= xpToNextLevel
          level++
          xpToNextLevel = getXPForLevel(level + 1) - getXPForLevel(level)
        }

        const session = getOrResetSession(get().sessionActivity)
        set({ xp, level, xpToNextLevel, sessionActivity: { ...session, xpEarned: session.xpEarned + amount } })
      },

      updateStats: (updates) => {
        set((state) => ({
          stats: { ...state.stats, ...updates },
        }))
      },

      recordMatchCompleted: (durationSeconds) => {
        const state = get()
        const session = getOrResetSession(state.sessionActivity)
        const newTotalMatches = state.stats.totalMatches + 1
        const newTotalDuration = state.stats.totalDuration + durationSeconds
        set({
          stats: {
            ...state.stats,
            totalMatches: newTotalMatches,
            totalDuration: newTotalDuration,
            averageMatchDuration: newTotalDuration / newTotalMatches,
          },
          sessionActivity: {
            ...session,
            matches: session.matches + 1,
            timeConnected: session.timeConnected + durationSeconds,
          },
        })
      },

      recordSessionTime: (seconds) => {
        const session = getOrResetSession(get().sessionActivity)
        set({
          sessionActivity: { ...session, timeConnected: session.timeConnected + seconds },
        })
      },

      syncFromAuth: (karmaXP, tier) => {
        const state = get()
        // Only sync if userStore has never been populated (karma is 0 and level is 1)
        // or if the auth value is higher (server is ahead)
        if (state.karma === 0 || karmaXP > state.karma) {
          const newTier = tier ? (tier as TierType) : calculateTier(karmaXP)
          set({ karma: karmaXP, tier: newTier })
        }
      },

      unlockAchievement: (achievement) => {
        const existing = get().achievements.find((a) => a.id === achievement.id)
        if (!existing) {
          set((state) => ({
            achievements: [
              ...state.achievements,
              { ...achievement, unlockedAt: Date.now() },
            ],
          }))
        }
      },

      addCosmetic: (cosmetic) => {
        const existing = get().cosmetics.find((c) => c.id === cosmetic.id)
        if (!existing) {
          set((state) => ({
            cosmetics: [...state.cosmetics, cosmetic],
          }))
        }
      },

      equipCosmetic: (cosmeticId) => {
        set((state) => ({
          cosmetics: state.cosmetics.map((c) => {
            // Find the cosmetic to equip
            const toEquip = state.cosmetics.find((x) => x.id === cosmeticId)
            if (!toEquip) return c

            // Unequip other cosmetics of same type, equip the selected one
            if (c.type === toEquip.type) {
              return { ...c, equipped: c.id === cosmeticId }
            }
            return c
          }),
        }))
      },

      setPreferredInterests: (interests) => {
        set({ preferredInterests: interests })
      },

      blockUser: (userId) => {
        set((state) => ({
          blockedUsers: [...state.blockedUsers, userId],
        }))
      },

      unblockUser: (userId) => {
        set((state) => ({
          blockedUsers: state.blockedUsers.filter((id) => id !== userId),
        }))
      },

      updateSettings: (settings) => {
        set((state) => ({
          settings: { ...state.settings, ...settings },
        }))
      },

      setProfile: (profile) => {
        set((state) => ({
          ...state,
          ...profile,
        }))
      },
    }),
    {
      name: 'dirmegle-user',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        karma: state.karma,
        level: state.level,
        xp: state.xp,
        xpToNextLevel: state.xpToNextLevel,
        tier: state.tier,
        stats: state.stats,
        sessionActivity: state.sessionActivity,
        achievements: state.achievements,
        cosmetics: state.cosmetics,
        preferredInterests: state.preferredInterests,
        blockedUsers: state.blockedUsers,
        settings: state.settings,
      }),
    }
  )
)

export default useUserStore
