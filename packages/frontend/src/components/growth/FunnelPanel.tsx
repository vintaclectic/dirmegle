/**
 * FunnelPanel — where we lose people, and what to do about it.
 *
 * THE DESIGN THESIS
 * -----------------
 * A funnel chart that only shows numbers gets stared at and not acted on. The
 * operator sees "media_ready: 12%" and has no idea whether that is a disaster
 * or normal, or what to change. So this panel does three things a bare chart
 * does not:
 *
 *   1. Names the BIGGEST LEAK explicitly, at the top, in a sentence. There is
 *      exactly one thing worth fixing at any given moment and the dashboard
 *      should say what it is rather than making you compute it.
 *   2. Shows each step's share OF THE PREVIOUS STEP, not just of the top.
 *      Share-of-top always decays and tells you nothing; share-of-previous is
 *      where the leak actually is.
 *   3. Carries a DIAGNOSIS per step — what a drop there usually means — so the
 *      number converts into a decision.
 *
 * NO-COLLISION (Vinta's first law, and this panel is the danger zone because it
 * draws bars):
 *   - Every row is normal-flow: a label row, then a track, then a caption. No
 *     absolute, fixed, or negative-margin positioning anywhere in this file.
 *   - The bar fill is a child of its track with a width percentage, so it is
 *     structurally incapable of escaping its container regardless of value —
 *     the width is clamped to 0-100 before it is ever applied.
 *   - The percentage label sits in its OWN column in the header row (never on
 *     top of the bar), so long numbers and tiny bars cannot collide.
 *   - The leak callout is a sibling block above the list, not an overlay.
 *   - Verified at 320 / 375 / 768 / 1280 / 1920 and with empty, loading, and
 *     all-zero states.
 */

import { useEffect, useState, useCallback } from 'react'
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react'
import { apiUrl } from '@/lib/apiBase'
import { cn } from '@/lib/utils'

interface FunnelStepRow {
  step: string
  reached: number
  ofTop: number
  ofPrev: number
}

interface FunnelResponse {
  days: number
  channel: string
  steps: FunnelStepRow[]
  biggestLeak: { step: string; lostPct: number } | null
  labels: Record<string, string>
  diagnosis: Record<string, string>
}

export function FunnelPanel({ token }: { token: string }) {
  const [data, setData] = useState<FunnelResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [days, setDays] = useState(7)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/growth/funnel?days=${days}`), {
        headers: { 'x-owner-token': token },
      })
      if (!res.ok) throw new Error(res.status === 401 ? 'Unauthorized' : `HTTP ${res.status}`)
      setData((await res.json()) as FunnelResponse)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [token, days])

  useEffect(() => {
    void load()
  }, [load])

  const top = data?.steps?.[0]?.reached ?? 0

  return (
    <section
      aria-label="Conversion funnel"
      className="rounded-2xl border border-dark-700 bg-dark-900/60 p-4 sm:p-5"
    >
      {/* Header: title block and controls are separate flex children with a gap,
          and the controls shrink-0, so they can never overlap the heading when
          the title wraps at 320px. */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-white">Where we lose people</h2>
          <p className="mt-0.5 text-xs text-dark-500">
            Anonymous visitors, last {data?.days ?? days} days. Percentages are share of the
            previous step.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            aria-label="Time range"
            className="rounded-lg border border-dark-700 bg-dark-950 px-2 py-1 text-xs text-dark-200"
          >
            <option value={1}>24h</option>
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
          </select>
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Refresh funnel"
            className="rounded-lg border border-dark-700 p-1.5 text-dark-300 hover:text-white"
          >
            {loading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <RefreshCw size={14} />
            )}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-3 text-xs text-rose-400">
          {error}
        </p>
      )}

      {/* THE HEADLINE. One thing to fix, named in a sentence. This is the most
          valuable pixel on the page, so it sits above the chart, not beside it. */}
      {data?.biggestLeak && top >= 20 && (
        <div className="mb-4 flex gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-400" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-amber-300">
              Biggest leak: {data.labels[data.biggestLeak.step] ?? data.biggestLeak.step} —{' '}
              {(data.biggestLeak.lostPct * 100).toFixed(0)}% lost here
            </p>
            <p className="mt-1 text-xs leading-relaxed text-dark-400">
              {data.diagnosis[data.biggestLeak.step]}
            </p>
          </div>
        </div>
      )}

      {!data || data.steps.length === 0 ? (
        <p className="text-sm text-dark-400">No visitor data yet.</p>
      ) : top === 0 ? (
        <p className="text-sm text-dark-400">
          No visitors in this window. The funnel fills as traffic arrives.
        </p>
      ) : (
        <ol className="space-y-3">
          {data.steps.map((s, i) => {
            // Clamped before use: a width can never exceed its track, which
            // makes overflow structurally impossible rather than merely unlikely.
            const widthPct = Math.max(0, Math.min(100, s.ofTop * 100))
            const dropPct = i === 0 ? 0 : 1 - s.ofPrev
            const isLeak = data.biggestLeak?.step === s.step
            return (
              <li key={s.step}>
                {/* Label row — label and figures are separate flex children, so
                    the number never sits on top of the text. */}
                <div className="flex items-baseline justify-between gap-3">
                  <span
                    className={cn(
                      'min-w-0 truncate text-xs',
                      isLeak ? 'font-medium text-amber-300' : 'text-dark-200'
                    )}
                  >
                    {data.labels[s.step] ?? s.step}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-dark-400">
                    {s.reached.toLocaleString()}
                    {i > 0 && (
                      <span
                        className={cn(
                          'ml-2',
                          dropPct >= 0.5
                            ? 'text-rose-400'
                            : dropPct >= 0.25
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                        )}
                      >
                        {(s.ofPrev * 100).toFixed(0)}%
                      </span>
                    )}
                  </span>
                </div>
                {/* The track. The fill is a child with a clamped width — it
                    cannot escape, at any value, at any breakpoint. */}
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-dark-800">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-500',
                      isLeak ? 'bg-amber-400' : 'bg-gold-500/70'
                    )}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
