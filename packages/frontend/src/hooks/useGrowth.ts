/**
 * Growth hooks — the client half of acquisition tracking and social proof.
 *
 * THREE JOBS, ALL FIRE-AND-FORGET
 * ------------------------------
 *  1. `useLandingTracker`  — on first paint, work out where this visitor came
 *     from and tell the API, so a signup minutes later can be attributed.
 *  2. `useGrowthPulse`     — poll the honest live-user counter for social proof.
 *  3. `visitorId()`        — a stable anonymous id, so a landing and a later
 *     signup can be stitched together without a cookie or a login.
 *
 * PRIVACY POSTURE — this is the part that matters. None of this is tracking in
 * the surveillance sense and it must never become that:
 *   - `visitorId` is a random UUID in localStorage. It is not a fingerprint, is
 *     not derived from any device characteristic, contains nothing about the
 *     person, and is cleared the moment they clear site data.
 *   - We send the referrer and the landing path. We do NOT send scroll depth,
 *     mouse movement, timing, screen fingerprints, or anything that could
 *     re-identify someone across sites.
 *   - Every call is fire-and-forget with a swallowed failure. Blocking the app
 *     on a metrics endpoint would be both a performance bug and a hostage
 *     situation for anyone running an ad blocker — which is a large share of
 *     the exact audience this product is for.
 */

import { useEffect, useState, useRef } from 'react'
import { apiUrl } from '@/lib/apiBase'

const VISITOR_KEY = 'dirmegle:visitorId'
const LANDED_KEY = 'dirmegle:landed'
const REF_KEY = 'dirmegle:ref'

/**
 * A stable, anonymous, per-browser id.
 *
 * `crypto.randomUUID` where available (every current browser); the fallback is
 * only for very old/hardened environments and is still random — it is never
 * derived from device characteristics, because that would be a fingerprint.
 */
export function visitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY)
    if (!id) {
      id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `v-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
      localStorage.setItem(VISITOR_KEY, id)
    }
    return id
  } catch {
    // Private mode with storage denied — a per-session id still lets the
    // signup in THIS session be attributed, which is most of the value.
    return `eph-${Math.random().toString(36).slice(2)}`
  }
}

/**
 * The referral code this visitor arrived with, if any.
 *
 * Persisted because the invite link lands on `/` but the code is needed at
 * `/auth`, possibly after the user browses first. Without persistence the
 * referrer would silently lose credit for anyone who didn't sign up instantly —
 * which is most people.
 */
export function storedRef(): string | null {
  try {
    return localStorage.getItem(REF_KEY)
  } catch {
    return null
  }
}

export function clearStoredRef(): void {
  try {
    localStorage.removeItem(REF_KEY)
  } catch {
    /* nothing to do */
  }
}

/** Read `?ref=` / `?utm_source=` off the URL and persist what matters. */
function captureUrlParams(): { ref: string | null; channel: string | null; campaign: string | null } {
  let ref: string | null = null
  let channel: string | null = null
  let campaign: string | null = null

  try {
    const p = new URLSearchParams(window.location.search)
    ref = p.get('ref')
    channel = p.get('utm_source') || p.get('src')
    campaign = p.get('utm_campaign')

    if (ref) {
      // Codes are 7 chars from a known alphabet; anything else is noise or an
      // injection attempt and is dropped rather than stored.
      const clean = ref.trim().toUpperCase().slice(0, 16)
      if (/^[0-9A-Z]+$/.test(clean)) {
        localStorage.setItem(REF_KEY, clean)
        ref = clean
      } else {
        ref = null
      }
    }
  } catch {
    /* malformed URL or storage denied — proceed with nulls */
  }

  return { ref, channel, campaign }
}

/**
 * Fire the landing beacon once per session, and register a referral click.
 *
 * Mount this at the app root. Guarded by a session flag AND a ref so that
 * React's development double-render, or a re-mount from a route change, cannot
 * produce two beacons — double-counted landings would corrupt the channel
 * report that acquisition spend is judged on.
 */
export function useLandingTracker(): void {
  const fired = useRef(false)

  useEffect(() => {
    if (fired.current) return
    fired.current = true

    let alreadyLanded = false
    try {
      alreadyLanded = sessionStorage.getItem(LANDED_KEY) === '1'
    } catch {
      /* storage denied — send once per mount, which the ref already bounds */
    }

    const { ref, channel, campaign } = captureUrlParams()
    const vid = visitorId()

    // A referral click is registered even on a repeat visit in the same
    // session, because `track` is idempotent per visitorId server-side and
    // losing an attribution is worse than a redundant call.
    if (ref) {
      void fetch(apiUrl('/referral/track'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: ref, visitorId: vid }),
        keepalive: true,
      }).catch(() => {})
    }

    if (alreadyLanded) return
    try {
      sessionStorage.setItem(LANDED_KEY, '1')
    } catch {
      /* best effort */
    }

    void fetch(apiUrl('/growth/land'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: vid,
        // `ref` present means the channel is 'referral' regardless of utm.
        channel: ref ? 'referral' : channel || undefined,
        campaign: campaign || undefined,
        referrer: document.referrer || undefined,
        landingPath: window.location.pathname || undefined,
      }),
      // keepalive so the beacon survives the navigation it may race with.
      keepalive: true,
    }).catch(() => {})
  }, [])
}

export interface GrowthPulse {
  activeNow: number
  peakToday: number
  matchesToday: number
  totalUsers: number
  countries: number
}

/**
 * Poll the public pulse for the live counter.
 *
 * 20s interval: the server caches for 10s, so this is the fastest cadence that
 * can ever return a new number — polling faster would be pure waste. Polling
 * pauses when the tab is hidden, because a backgrounded tab updating a counter
 * nobody is looking at is just battery drain on mobile, where most of this
 * product's traffic lives.
 */
export function useGrowthPulse(intervalMs = 20_000): GrowthPulse | null {
  const [pulse, setPulse] = useState<GrowthPulse | null>(null)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    const tick = async () => {
      if (cancelled) return
      // Skip the fetch entirely while hidden, but keep the loop alive so the
      // counter is fresh the instant the user comes back.
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        try {
          const res = await fetch(apiUrl('/growth/pulse'))
          if (res.ok && !cancelled) {
            const data = (await res.json()) as GrowthPulse
            if (typeof data?.activeNow === 'number') setPulse(data)
          }
        } catch {
          // Silent: a missing counter renders as nothing (see LivePulse), which
          // is far better than an error state on a marketing page.
        }
      }
      timer = setTimeout(tick, intervalMs)
    }

    void tick()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [intervalMs])

  return pulse
}
