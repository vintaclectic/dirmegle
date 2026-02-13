/**
 * Privacy Settings Store - DTS||PES Phase 5
 *
 * Manages user privacy preferences for WebRTC connections,
 * signaling encryption, and IP leak protection.
 *
 * All settings persist across sessions via localStorage.
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type PrivacyLevel = 'standard' | 'enhanced' | 'maximum'

export interface PrivacyState {
  // Settings
  relayOnlyMode: boolean       // Force TURN relay - hides IP from peers
  encryptSignaling: boolean    // E2EE for signaling (Phase 2)
  encryptChat: boolean         // E2EE for text chat (Phase 3)
  anonymousMode: boolean       // Use anonymous handle instead of username
  blockWebRTCIPLeak: boolean   // Filter host ICE candidates

  // Computed
  privacyLevel: PrivacyLevel

  // Actions
  toggleRelayMode: () => void
  toggleEncryptSignaling: () => void
  toggleEncryptChat: () => void
  toggleAnonymousMode: () => void
  toggleBlockWebRTCIPLeak: () => void
  setRelayOnlyMode: (value: boolean) => void
  setEncryptSignaling: (value: boolean) => void
  setEncryptChat: (value: boolean) => void
  setAnonymousMode: (value: boolean) => void
  setBlockWebRTCIPLeak: (value: boolean) => void
  resetToDefaults: () => void
}

function computePrivacyLevel(state: {
  relayOnlyMode: boolean
  encryptSignaling: boolean
  encryptChat: boolean
  blockWebRTCIPLeak: boolean
}): PrivacyLevel {
  const { relayOnlyMode, encryptSignaling, encryptChat, blockWebRTCIPLeak } = state

  // Maximum: relay mode + all encryption + IP leak blocking
  if (relayOnlyMode && encryptSignaling && encryptChat && blockWebRTCIPLeak) {
    return 'maximum'
  }

  // Enhanced: at least encryption enabled and IP leak blocking
  if ((encryptSignaling || encryptChat) && blockWebRTCIPLeak) {
    return 'enhanced'
  }

  // Standard: defaults or minimal protection
  return 'standard'
}

const defaultSettings = {
  relayOnlyMode: false,
  encryptSignaling: true,
  encryptChat: true,
  anonymousMode: false,
  blockWebRTCIPLeak: true,
}

export const usePrivacyStore = create<PrivacyState>()(
  persist(
    (set, get) => ({
      ...defaultSettings,
      privacyLevel: computePrivacyLevel(defaultSettings),

      toggleRelayMode: () => {
        const next = !get().relayOnlyMode
        const state = { ...get(), relayOnlyMode: next }
        set({
          relayOnlyMode: next,
          privacyLevel: computePrivacyLevel(state),
        })
      },

      toggleEncryptSignaling: () => {
        const next = !get().encryptSignaling
        const state = { ...get(), encryptSignaling: next }
        set({
          encryptSignaling: next,
          privacyLevel: computePrivacyLevel(state),
        })
      },

      toggleEncryptChat: () => {
        const next = !get().encryptChat
        const state = { ...get(), encryptChat: next }
        set({
          encryptChat: next,
          privacyLevel: computePrivacyLevel(state),
        })
      },

      toggleAnonymousMode: () => {
        set({ anonymousMode: !get().anonymousMode })
      },

      toggleBlockWebRTCIPLeak: () => {
        const next = !get().blockWebRTCIPLeak
        const state = { ...get(), blockWebRTCIPLeak: next }
        set({
          blockWebRTCIPLeak: next,
          privacyLevel: computePrivacyLevel(state),
        })
      },

      setRelayOnlyMode: (value) => {
        const state = { ...get(), relayOnlyMode: value }
        set({
          relayOnlyMode: value,
          privacyLevel: computePrivacyLevel(state),
        })
      },

      setEncryptSignaling: (value) => {
        const state = { ...get(), encryptSignaling: value }
        set({
          encryptSignaling: value,
          privacyLevel: computePrivacyLevel(state),
        })
      },

      setEncryptChat: (value) => {
        const state = { ...get(), encryptChat: value }
        set({
          encryptChat: value,
          privacyLevel: computePrivacyLevel(state),
        })
      },

      setAnonymousMode: (value) => {
        set({ anonymousMode: value })
      },

      setBlockWebRTCIPLeak: (value) => {
        const state = { ...get(), blockWebRTCIPLeak: value }
        set({
          blockWebRTCIPLeak: value,
          privacyLevel: computePrivacyLevel(state),
        })
      },

      resetToDefaults: () => {
        set({
          ...defaultSettings,
          privacyLevel: computePrivacyLevel(defaultSettings),
        })
      },
    }),
    {
      name: 'dirmegle-privacy',
      // Recompute privacy level on rehydration
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.privacyLevel = computePrivacyLevel(state)
        }
      },
    }
  )
)

export default usePrivacyStore
