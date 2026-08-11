/**
 * ReferralWelcome — the "Maya invited you" banner.
 *
 * THE CONVERSION MECHANIC
 * -----------------------
 * A referred visitor arrives with borrowed trust, and that trust has a
 * half-life measured in seconds. If the landing page looks identical to what a
 * cold visitor sees, the referral's entire advantage evaporates — the visitor
 * has no confirmation their friend's link even worked. Naming the inviter and
 * the gift immediately is the single highest-leverage change available on a
 * referred visit, because it converts an anonymous pageview into a social
 * obligation ("my friend actually gave me something").
 *
 * Referred traffic is also the highest-intent traffic any product ever gets, so
 * this banner is the one place a little prominence is earned.
 *
 * HONESTY: rendered ONLY after the API confirms the code is real and returns the
 * inviter's username. An unverified or invalid code renders nothing at all — we
 * never show "someone invited you!" on a bad code, because a fake welcome is
 * exactly the kind of small lie that teaches users to distrust the rest.
 *
 * NO-COLLISION: normal-flow block element with its own margin. Not fixed, not
 * absolute, no transform. It pushes content down rather than covering it, so it
 * cannot collide with the nav, the hero, or the CTA at any width. Dismissal
 * removes it from flow entirely.
 */

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Gift, X } from 'lucide-react'
import { apiUrl } from '@/lib/apiBase'
import { storedRef } from '@/hooks/useGrowth'
import { cn } from '@/lib/utils'

interface Preview {
  valid: boolean
  inviterUsername: string | null
  inviterAvatarUrl: string | null
  inviteeDays: number
}

const DISMISS_KEY = 'dirmegle:refWelcomeDismissed'

export function ReferralWelcome({ className }: { className?: string }) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    const code = storedRef()
    if (!code) return

    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') {
        setDismissed(true)
        return
      }
    } catch {
      /* storage denied — show it; dismissal just won't persist */
    }

    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(apiUrl(`/referral/preview?code=${encodeURIComponent(code)}`))
        if (!res.ok) return
        const json = (await res.json()) as Preview
        // Only render on a CONFIRMED code with a real inviter name.
        if (!cancelled && json?.valid && json.inviterUsername) setPreview(json)
      } catch {
        /* silent — no banner is the correct failure mode */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const dismiss = () => {
    setDismissed(true)
    try {
      sessionStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* best effort */
    }
  }

  return (
    <AnimatePresence>
      {preview && !dismissed && (
        <motion.aside
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.3 }}
          // overflow-hidden makes the height animation clean and guarantees the
          // content can never spill during the transition.
          className={cn('overflow-hidden', className)}
        >
          <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-xl border border-primary-500/30 bg-primary-500/10 px-3 py-2.5 sm:px-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-500/20">
              <Gift className="h-4.5 w-4.5 text-primary-300" aria-hidden="true" />
            </span>

            {/* min-w-0 lets the text truncate instead of forcing the row wider
                than the viewport — the classic flex overflow trap. */}
            <p className="min-w-0 flex-1 text-sm text-white">
              <strong className="font-semibold">{preview.inviterUsername}</strong>{' '}
              invited you.{' '}
              <span className="text-primary-200">
                {preview.inviteeDays} days free
              </span>{' '}
              <span className="text-dark-300">when you sign up.</span>
            </p>

            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss invite banner"
              // 44px touch target, and shrink-0 so it never gets squeezed out.
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-dark-400 transition-colors hover:bg-white/5 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}

export default ReferralWelcome
