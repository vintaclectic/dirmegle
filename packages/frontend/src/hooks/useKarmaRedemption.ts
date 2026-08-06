/**
 * DTS||PES Phase 4 - Hook for redeeming blind signature karma tokens
 */

import { useState, useCallback } from 'react'
import { KarmaTokenStore } from '../lib/blindSignature'
import { useUserStore } from '../stores/userStore'
import { useAuthStore } from '../stores/authStore'

// Resolved centrally so an empty VITE_API_URL means "same origin, /api prefix"
// instead of localhost (which would point every user at their own machine) or a
// bare '' (which 404s with an empty body). See lib/apiBase.ts.
import { apiUrl } from '../lib/apiBase'


export function useKarmaRedemption() {
  const [isRedeeming, setIsRedeeming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const addXP = useUserStore((s) => s.addXP)
  const { token } = useAuthStore()

  /**
   * Redeems all available karma tokens.
   */
  const redeemAllTokens = useCallback(async () => {
    setIsRedeeming(true)
    setError(null)

    try {
      const tokens = await KarmaTokenStore.getTokens()

      if (tokens.length === 0) {
        return { success: true, redeemedCount: 0, totalKarma: 0 }
      }

      let redeemedCount = 0
      let totalKarma = 0

      for (const { token: karmaToken, signature, amount } of tokens) {
        try {
          const response = await fetch(apiUrl('/karma/blind/redeem'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            credentials: 'include',
            body: JSON.stringify({ token: karmaToken, signature, amount }),
          })

          if (response.ok) {
            await KarmaTokenStore.removeToken(karmaToken)
            addXP(amount)
            redeemedCount++
            totalKarma += amount
          }
        } catch (err) {
          console.error('[KARMA-REDEEM] Error redeeming token:', err)
        }
      }

      return { success: true, redeemedCount, totalKarma }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setError(msg)
      return { success: false, redeemedCount: 0, totalKarma: 0 }
    } finally {
      setIsRedeeming(false)
    }
  }, [token, addXP])

  /**
   * Gets the total available karma from stored tokens.
   */
  const getAvailableKarma = useCallback(async () => {
    return await KarmaTokenStore.getTotalKarma()
  }, [])

  return {
    redeemAllTokens,
    getAvailableKarma,
    isRedeeming,
    error,
  }
}
