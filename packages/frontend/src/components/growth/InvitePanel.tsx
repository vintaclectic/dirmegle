/**
 * InvitePanel — the viral loop's surface.
 *
 * THE CONVERSION INSIGHT MOST INVITE UIs MISS
 * -------------------------------------------
 * Almost every referral UI leads with what the *sender* earns ("Get 7 days
 * free!"). That framing asks the user to sell their friends for a coupon, which
 * makes generous people feel gross and is why most invite panels convert at
 * near zero. This one leads with what the *friend* gets — "they get 14 days" —
 * and treats the sender's reward as the footnote it should be. Giving a gift is
 * a socially safe act; collecting a bounty on your friends is not.
 *
 * That is also the Retention Doctrine's first test in practice: if the user saw
 * exactly how this hook works, they would thank us — because the honest
 * description of it is "you gave your friend two weeks of the paid product."
 *
 * WHY THE REWARD IS TIME, NOT TIER
 * DirMegle has one price for everything, so there is no ladder to bribe someone
 * up. An invite grants *days of the whole product* to both sides. Nothing is
 * held back and nothing is a teaser rung — see packages/shared/constants/referral.ts.
 *
 * NO-COLLISION: single-column normal flow at every width, with ZERO overlays.
 * There is no absolute or fixed positioning in this component at all — the copy
 * confirmation lives in a reserved fixed-height row rather than floating over
 * the controls (an earlier version pinned it to the card's bottom edge, where it
 * sat on top of the "Get a new code" button). Every element owns its own space,
 * long links break rather than overflow, and the card grows to fit its content.
 */

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Copy, Check, Share2, Gift, Users, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { apiUrl } from '@/lib/apiBase'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/lib/utils'

/**
 * Mirrors GET /api/referral/me exactly.
 *
 * The API returns the summary FLAT (spread at the top level) with the reward
 * constants nested under `reward` — see packages/api/src/routes/referral.ts.
 * Typed to match rather than reshaped on the server, because the server's shape
 * is already the correct one and the referral route is owned elsewhere.
 */
interface ReferralMeResponse {
  code: string
  link: string
  shareText: string
  qualified: number
  pending: number
  bankedDays: number
  daysEarned: number
  reward: { inviterDays: number; inviteeDays: number; maxBankedDays: number }
  nextMilestone: { count: number; label: string; karma: number } | null
  currentMilestone: { count: number; label: string } | null
}

export function InvitePanel({ className }: { className?: string }) {
  const token = useAuthStore((s) => s.token)
  const [data, setData] = useState<ReferralMeResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const [rotating, setRotating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(apiUrl('/referral/me'), {
          headers: { Authorization: `Bearer ${token}` },
        })
        const json = await res.json()
        if (cancelled) return
        if (!res.ok) {
          setError('Could not load your invite link.')
        } else {
          // Flat response; `data` unwrap kept as a tolerance in case the route
          // is ever moved behind the envelope the rest of the API uses.
          setData((json?.data ?? json) as ReferralMeResponse)
        }
      } catch {
        if (!cancelled) setError('Could not load your invite link.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token])

  /**
   * Copy with a graceful fallback.
   *
   * `navigator.clipboard` requires a secure context and can be denied by
   * permission policy. The `execCommand` path is deprecated but is still the
   * only thing that works in those cases, and a dead copy button on the one
   * screen whose entire purpose is sharing a link is unacceptable.
   */
  const copy = async (text: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text)
      } else {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      void logIntent('copy')
    } catch {
      setError('Copy failed — you can select the link manually.')
    }
  }

  /** Tell the API an invite was attempted — the "ask" half of k. */
  const logIntent = async (destination: string) => {
    if (!token) return
    try {
      await fetch(apiUrl('/referral/share'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ destination }),
      })
    } catch {
      /* an unlogged intent is a metrics gap, never a user-facing failure */
    }
  }

  /**
   * Native share sheet where available (this is a mobile-first product, and on
   * mobile the OS sheet converts far better than any in-page list of buttons
   * because it surfaces the user's *actual* most-used contacts).
   */
  const share = async () => {
    if (!data) return
    if (navigator.share) {
      try {
        await navigator.share({ title: 'DirMegle', text: data.shareText, url: data.link })
        void logIntent('native')
        return
      } catch {
        // User dismissed the sheet — not an error, and not worth a message.
        return
      }
    }
    void copy(data.shareText)
  }

  const rotate = async () => {
    if (!token || rotating) return
    setRotating(true)
    try {
      const res = await fetch(apiUrl('/referral/rotate'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (res.ok) setData((prev) => (prev ? { ...prev, ...(json?.data ?? json) } : prev))
    } catch {
      setError('Could not get a new code.')
    } finally {
      setRotating(false)
    }
  }

  if (loading) {
    return (
      <div
        className={cn(
          'flex min-h-[180px] items-center justify-center rounded-2xl border border-dark-700 bg-dark-900/60',
          className
        )}
      >
        <Loader2 className="h-5 w-5 animate-spin text-primary-400" aria-hidden="true" />
        <span className="sr-only">Loading your invite link</span>
      </div>
    )
  }

  if (!token || !data) {
    return (
      <div
        className={cn(
          'rounded-2xl border border-dark-700 bg-dark-900/60 p-5 text-center',
          className
        )}
      >
        <p className="text-sm text-dark-300">
          {error ?? 'Sign in to get your invite link.'}
        </p>
      </div>
    )
  }

  return (
    <section
      className={cn(
        // `relative` scopes the toast below to THIS card — that is what keeps
        // the confirmation from ever escaping onto other UI.
        'relative overflow-hidden rounded-2xl border border-dark-700 bg-dark-900/60 p-4 sm:p-6',
        className
      )}
      aria-labelledby="invite-heading"
    >
      {/* Header: the gift framing, not the bounty framing. */}
      <header className="mb-4 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-500/15">
          <Gift className="h-5 w-5 text-primary-400" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="invite-heading" className="text-base font-semibold text-white sm:text-lg">
            Give {data.reward.inviteeDays} days free
          </h2>
          <p className="mt-0.5 text-sm text-dark-300">
            Anyone who joins with your link gets {data.reward.inviteeDays} days of
            everything. You get {data.reward.inviterDays} when they stick around.
          </p>
        </div>
      </header>

      {/* The code. Large, selectable, tabular so it never reflows. */}
      <div className="mb-3 rounded-xl border border-dark-700 bg-dark-950/70 p-3">
        <p className="mb-1 text-[11px] uppercase tracking-wider text-dark-400">Your link</p>
        {/* break-all is the overflow defense: a long origin can never push the
            card wider than its container at 320px. */}
        <p className="break-all font-mono text-sm text-primary-300 select-all">{data.link}</p>
      </div>

      {/* Actions. 44px minimum touch targets, stacked on mobile. */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          onClick={() => copy(data.link)}
          variant="primary"
          size="lg"
          fullWidth
          className="min-h-[44px]"
          leftIcon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        >
          {copied ? 'Copied' : 'Copy link'}
        </Button>
        <Button
          onClick={share}
          variant="secondary"
          size="lg"
          fullWidth
          className="min-h-[44px]"
          leftIcon={<Share2 className="h-4 w-4" />}
        >
          Share
        </Button>
      </div>

      {/* Progress. Only rendered once there's something true to show, so a new
          user never sees a row of zeros telling them they've failed already. */}
      {(data.qualified > 0 || data.pending > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-dark-800 pt-3">
          <span className="flex items-center gap-1.5 text-sm text-dark-200">
            <Users className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <strong className="tabular-nums text-white">{data.qualified}</strong> joined
          </span>
          {data.pending > 0 && (
            <span className="text-sm text-dark-400">
              <strong className="tabular-nums">{data.pending}</strong> settling in
            </span>
          )}
          {data.bankedDays > 0 && (
            <span className="text-sm text-primary-300">
              <strong className="tabular-nums">{data.bankedDays}</strong> days earned
            </span>
          )}
        </div>
      )}

      {/* The open loop (Retention Doctrine test 5): name what's next, so there
          is always an unfinished thing pulling them back. */}
      {data.nextMilestone && (
        <p className="mt-3 text-xs text-dark-400">
          {data.nextMilestone.count - data.qualified} more to reach{' '}
          <span className="text-primary-300">{data.nextMilestone.label}</span>
        </p>
      )}

      {/* Rotation is the honest escape hatch: a code posted publicly can be
          burned. Quiet and secondary — most users never need it. */}
      <button
        type="button"
        onClick={rotate}
        disabled={rotating}
        className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-xs text-dark-500 transition-colors hover:text-dark-300 disabled:opacity-50"
      >
        <RefreshCw className={cn('h-3.5 w-3.5', rotating && 'animate-spin')} aria-hidden="true" />
        Get a new code
      </button>

      {/*
        Copy confirmation — a RESERVED LANE in normal flow, not an overlay.

        This began as an absolutely-positioned toast pinned to the card's bottom
        edge, which put it directly on top of the "Get a new code" button above.
        Two interactive/readable things in the same pixels is the cardinal sin,
        so the toast was removed entirely in favour of a fixed-height row that
        always occupies its own space.

        The 20px height is reserved whether or not the message is showing, so the
        card never changes height when it appears — no layout shift, and nothing
        below it ever moves. It cannot collide with anything because it is a
        sibling in the flex/block flow like every other row in this card.
      */}
      <div className="mt-2 flex h-5 items-center" aria-live="polite">
        <AnimatePresence>
          {copied && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-xs font-medium text-emerald-400"
            >
              Link copied
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-xs text-rose-400">
          {error}
        </p>
      )}
    </section>
  )
}

export default InvitePanel
