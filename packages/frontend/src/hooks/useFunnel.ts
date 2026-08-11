/**
 * Funnel tracking — the client half of "where do we lose people?"
 *
 * WHAT THIS IS NOT
 * ----------------
 * It is not analytics in the surveillance sense, and it must never become that.
 * It reports ONE integer per visitor: the deepest step of the product they
 * reached. No scroll depth, no mouse movement, no dwell timing, no screen
 * fingerprint, no message content, no peer identity. If a user read this file
 * they should shrug — that is the bar (Retention Doctrine test 1: generous, not
 * predatory), and it is a particularly load-bearing bar for a product whose
 * whole pitch is being the honest version of random video chat.
 *
 * WHY THE CLIENT REPORTS ANYTHING AT ALL
 * --------------------------------------
 * Three of the most important steps are only observable in the browser and are
 * invisible to any server: whether the visitor stayed past the fold, whether
 * they were shown the camera prompt, and whether they granted it. The camera
 * gate is typically the single largest leak in a video product's funnel, and no
 * amount of server logging can see it. So the client reports its own INTENT —
 * and the server, never the client, certifies that a match actually happened.
 * See CLIENT_REPORTABLE_STEPS.
 *
 * DEDUPED CLIENT-SIDE, MONOTONIC SERVER-SIDE
 * ------------------------------------------
 * The server already ignores any step shallower than what it has stored, so
 * correctness never depends on the client behaving. The local dedupe exists
 * purely to avoid pointless network calls on a re-render or a re-queue — the
 * cheapest beacon is the one never sent, and on mobile that is battery.
 */

import { useEffect, useRef } from 'react'
import { apiUrl } from '@/lib/apiBase'
import { visitorId } from './useGrowth'
import { stepDepth, type ClientReportableStep } from '@dirmegle/shared'

/** Deepest step already reported in this browser, so we never re-send one. */
const REACHED_KEY = 'dirmegle:funnelDepth'

function reachedDepth(): number {
  try {
    const raw = sessionStorage.getItem(REACHED_KEY)
    const n = raw ? Number.parseInt(raw, 10) : -1
    return Number.isFinite(n) ? n : -1
  } catch {
    return -1
  }
}

function setReachedDepth(d: number): void {
  try {
    sessionStorage.setItem(REACHED_KEY, String(d))
  } catch {
    /* storage denied — the server's monotonic guard still keeps data correct */
  }
}

/**
 * Report a funnel step. Safe to call as often as you like.
 *
 * Fire-and-forget with a swallowed failure, `keepalive` so a beacon survives
 * the navigation it may race with. A metrics call must never block, delay, or
 * break anything a user is doing — and for the large share of this audience
 * running an ad blocker, it must fail invisibly rather than hang.
 */
export function trackStep(step: ClientReportableStep): void {
  try {
    const depth = stepDepth(step)
    if (depth < 0) return
    // Already at or past this step — nothing new to say.
    if (depth <= reachedDepth()) return
    setReachedDepth(depth)

    void fetch(apiUrl('/growth/step'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: visitorId(), step }),
      keepalive: true,
    }).catch(() => {})
  } catch {
    /* never let instrumentation surface to a user */
  }
}

/**
 * Fire a step once when a component mounts (or when `when` first turns true).
 *
 * The `when` parameter is what makes this usable for conditional milestones
 * like "camera granted", which are not mount events but state transitions.
 */
export function useFunnelStep(step: ClientReportableStep, when = true): void {
  const fired = useRef(false)

  useEffect(() => {
    if (!when || fired.current) return
    fired.current = true
    trackStep(step)
  }, [step, when])
}

/**
 * ENGAGEMENT — "they did not bounce."
 *
 * Defined as still being present after a short dwell OR having scrolled. Both
 * signals are needed: a fast reader who scrolls immediately and a slow one who
 * reads the hero without scrolling are both engaged, and counting only one of
 * them would systematically misjudge the landing page.
 *
 * The 8-second threshold is chosen to sit comfortably past a bounce (sub-3s)
 * without waiting so long that a genuinely interested visitor who clicks
 * through quickly is missed — though in practice such a visitor reports `cta`
 * anyway, which supersedes it.
 *
 * Deliberately NOT a scroll-depth tracker: we record a single boolean-shaped
 * step, never a continuous position stream.
 */
export function useEngagementTracker(): void {
  useEffect(() => {
    let done = false
    const fire = () => {
      if (done) return
      done = true
      trackStep('engaged')
      cleanup()
    }

    const onScroll = () => {
      // A meaningful scroll, not a stray wheel nudge or an on-screen keyboard
      // shifting the viewport on mobile.
      if (window.scrollY > 120) fire()
    }

    const timer = window.setTimeout(fire, 8_000)
    window.addEventListener('scroll', onScroll, { passive: true })

    function cleanup() {
      window.clearTimeout(timer)
      window.removeEventListener('scroll', onScroll)
    }

    return cleanup
  }, [])
}
