/**
 * LivePulse — the honest social proof strip.
 *
 * WHY THIS COMPONENT EXISTS
 * -------------------------
 * A random-video-chat product has exactly one fatal objection: "nobody's on
 * there." Every visitor is silently asking it. The single most effective answer
 * is a real number that moves while they watch it.
 *
 * THE HONESTY RULE (non-negotiable, and it is a growth decision, not just an
 * ethical one): these numbers are never inflated, never seeded with fake
 * browsers, never "n × 7 for social proof". A user who catches the counter
 * lying stops believing the karma score, the match queue, the price, and the
 * open-source claim — the whole trust stack collapses at once. Honest social
 * proof compounds; fake social proof is a loan against the brand taken out at
 * a rate you cannot pay.
 *
 * Which is why the empty state is the interesting design problem here, and it
 * is solved by never showing a bad number rather than by inventing a good one:
 *   - counter unavailable  -> render NOTHING (no error, no zero, no skeleton
 *                             that implies a number is coming)
 *   - genuinely quiet      -> lead with the 24h conversation count and the
 *                             country count, which are large and true even at
 *                             3am, instead of "2 online"
 *
 * LAYOUT / NO-COLLISION: this is a normal-flow flex row that wraps. It has no
 * absolute or fixed positioning, no negative margins, and no transforms that
 * move it out of its box — so it cannot collide with anything at any width. The
 * dot's ping animation is scaled inside its own fixed 8px cell and clipped by
 * nothing. Each stat is an indivisible unit with its own padding, and the row
 * wraps to as many lines as it needs rather than overflowing at 320px.
 */

import { motion } from 'framer-motion'
import { Users, MessageCircle, Globe } from 'lucide-react'
import { useGrowthPulse } from '@/hooks/useGrowth'
import { cn } from '@/lib/utils'

/**
 * Below this, the live count is not persuasive on its own, so we lead with the
 * 24-hour numbers instead. This is the "quiet hours" threshold — a real product
 * at 4am UTC should look calm, not dead, and the honest way to do that is to
 * change *which true number* you lead with, never to fake the number.
 */
const LIVE_COUNT_FLOOR = 8

export interface LivePulseProps {
  /** `hero` is the large landing treatment; `inline` is the compact strip. */
  variant?: 'hero' | 'inline'
  className?: string
}

export function LivePulse({ variant = 'inline', className }: LivePulseProps) {
  const pulse = useGrowthPulse()

  // No data yet, or the endpoint is unreachable: render nothing at all. An
  // absent element is invisible; a "0 online" is actively repellent.
  if (!pulse) return null

  const showLive = pulse.activeNow >= LIVE_COUNT_FLOOR
  const isHero = variant === 'hero'

  /** Stats are chosen so at least one is always genuinely impressive. */
  const stats: { icon: typeof Users; value: string; label: string; live?: boolean }[] = []

  if (showLive) {
    stats.push({
      icon: Users,
      value: pulse.activeNow.toLocaleString(),
      label: 'online now',
      live: true,
    })
  } else if (pulse.peakToday >= LIVE_COUNT_FLOOR) {
    // Quiet right this second, but today was busy — true and reassuring.
    stats.push({
      icon: Users,
      value: pulse.peakToday.toLocaleString(),
      label: 'peak today',
    })
  }

  if (pulse.matchesToday > 0) {
    stats.push({
      icon: MessageCircle,
      value: pulse.matchesToday.toLocaleString(),
      label: 'chats today',
    })
  }

  if (pulse.countries > 1) {
    stats.push({
      icon: Globe,
      value: pulse.countries.toLocaleString(),
      label: 'countries',
    })
  }

  // Every stat was below its own honesty floor. Say nothing.
  if (stats.length === 0) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.15 }}
      className={cn(
        // flex-wrap is the collision defense: at 320px these stack instead of
        // overflowing. justify-center keeps a wrapped row visually intentional.
        'flex flex-wrap items-center justify-center',
        isHero ? 'gap-3 sm:gap-5' : 'gap-2 sm:gap-4',
        className
      )}
      // Announced politely so a screen reader user hears the count once it
      // arrives, without it interrupting whatever they're reading.
      aria-live="polite"
    >
      {stats.map((s) => {
        const Icon = s.icon
        return (
          <div
            key={s.label}
            className={cn(
              'flex items-center rounded-full border border-white/10 bg-white/[0.04]',
              'backdrop-blur-sm',
              // 44px min-height honors the touch-target floor even though these
              // are not interactive — it keeps the row's rhythm consistent with
              // the buttons beside it and prevents a cramped mobile strip.
              isHero
                ? 'gap-2 px-3.5 py-2 min-h-[44px] sm:px-4'
                : 'gap-1.5 px-3 py-1.5 min-h-[36px]'
            )}
          >
            {/* The live dot lives in its own fixed cell so the ping animation
                can never expand the layout or touch the icon beside it. */}
            {s.live ? (
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
            ) : (
              <Icon
                className={cn('shrink-0 text-primary-400', isHero ? 'h-4 w-4' : 'h-3.5 w-3.5')}
                aria-hidden="true"
              />
            )}

            <span
              className={cn(
                'font-semibold tabular-nums text-white',
                isHero ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
              )}
            >
              {s.value}
            </span>
            <span
              className={cn(
                'whitespace-nowrap text-dark-300',
                isHero ? 'text-xs sm:text-sm' : 'text-[11px] sm:text-xs'
              )}
            >
              {s.label}
            </span>
          </div>
        )
      })}
    </motion.div>
  )
}

export default LivePulse
