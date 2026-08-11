/**
 * PortfolioNote — the one place DirMegle mentions another DirCo product.
 *
 * WHAT THIS IS NOT: a banner, a modal, an interstitial, a toast, or anything
 * that appears while the user is doing something. Vinta's directive is to carry
 * DirMegle's attention over to the other products, and the way to lose that
 * attention permanently is to interrupt for it. So this is a quiet card at the
 * bottom of the profile page, shown to people who have already had a good
 * experience here, at most once per product, dismissible forever.
 *
 * WHY IT SAYS WHY. The `because` line is not decoration — it is the difference
 * between a recommendation and an ad. "You have karma here; this is that idea
 * everywhere else" respects the reader; "Check out our other apps!" does not.
 * Retention Doctrine test 6 also requires every prompt to answer "why am I
 * seeing this?", and this answers it in the copy itself rather than in a
 * tooltip nobody opens.
 *
 * DISMISSAL IS PERMANENT AND LOCAL. Clicking dismiss writes the product key to
 * localStorage and it is never shown again, with no server round-trip and no
 * "are you sure?". A dismissal that has to be repeated is not a dismissal.
 *
 * NO-COLLISION: normal-flow block, no absolute/fixed positioning, no overlay.
 * The dismiss control is a sibling in the header row with its own column and
 * `shrink-0`, so it can never sit on the title at any width. Long product names
 * and blurbs wrap inside the card; the card grows rather than spilling.
 */

import { useState } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import {
  pickPortfolioProduct,
  PORTFOLIO_RULES,
  type PortfolioGate,
} from '@dirmegle/shared'

const SEEN_KEY = 'dirmegle:portfolioSeen'
const LAST_KEY = 'dirmegle:portfolioLastAt'

function readSeen(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    return raw ? (JSON.parse(raw) as string[]) : []
  } catch {
    return []
  }
}

function markSeen(key: string): void {
  try {
    const next = Array.from(new Set([...readSeen(), key]))
    localStorage.setItem(SEEN_KEY, JSON.stringify(next))
    localStorage.setItem(LAST_KEY, new Date().toISOString())
  } catch {
    /* storage denied — the card simply reappears next visit, which is
       acceptable; we never fall back to showing MORE than the rules allow */
  }
}

function daysSinceLastMention(): number | null {
  try {
    const raw = localStorage.getItem(LAST_KEY)
    if (!raw) return null
    const ms = Date.now() - Date.parse(raw)
    return Number.isFinite(ms) ? ms / 86_400_000 : null
  } catch {
    return null
  }
}

/**
 * @param earned  Which gates this user has satisfied. The caller owns this,
 *                because only the app knows whether the person activated,
 *                returned, or invited — and getting it wrong would mean
 *                recommending a second product to someone the first one has
 *                not yet served.
 */
export function PortfolioNote({
  earned,
  surface = 'profile',
}: {
  earned: PortfolioGate[]
  surface?: string
}) {
  const [dismissed, setDismissed] = useState(false)

  const product = pickPortfolioProduct({
    earned,
    seen: readSeen(),
    daysSinceLastMention: daysSinceLastMention(),
    surface,
  })

  // The common case, by design: nothing to say.
  if (!product || dismissed) return null

  const dismiss = () => {
    markSeen(product.key)
    setDismissed(true)
  }

  return (
    <section
      aria-label="Something else you might like"
      className="rounded-2xl border border-dark-800 bg-dark-900/40 p-4"
    >
      {/* Header row: label and dismiss are separate flex children with a gap
          and shrink-0 on the control, so they cannot collide when the label
          wraps at 320px. */}
      <div className="mb-2 flex items-start justify-between gap-3">
        <p className="min-w-0 text-[11px] uppercase tracking-wider text-dark-500">
          Something else you might like
        </p>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss, and do not show this again"
          className="shrink-0 rounded-md p-1 text-dark-500 transition-colors hover:text-dark-300"
        >
          <X size={14} />
        </button>
      </div>

      <h3 className="text-sm font-semibold text-white">{product.name}</h3>
      <p className="mt-1 text-xs leading-relaxed text-dark-300">{product.blurb}</p>

      {/* The reason. This line is why it is a recommendation and not an ad. */}
      <p className="mt-2 text-xs italic leading-relaxed text-dark-500">{product.because}</p>

      <a
        href={product.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => markSeen(product.key)}
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-gold-400 transition-colors hover:text-gold-300"
      >
        Take a look
        <ArrowUpRight size={13} className="shrink-0" />
      </a>

      <p className="mt-3 text-[11px] leading-relaxed text-dark-600">
        You are seeing this once because you have actually used DirMegle. Dismiss it and it
        will not come back.
      </p>
    </section>
  )
}

/** Re-exported for callers that want to reason about the rules. */
export { PORTFOLIO_RULES }
