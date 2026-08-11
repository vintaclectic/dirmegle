/**
 * TricklePanel — what the marketing engine will say next, and why.
 *
 * WHY THIS EXISTS
 * ---------------
 * An automation Vinta cannot inspect is an automation Vinta cannot trust — and
 * an untrusted automation gets switched off, which is the worst outcome for a
 * system whose entire value is unbroken cadence. So the planner's state is
 * surfaced: which angle is queued next, how much of the library is rested, and
 * whether Reddit has earned a promotional post yet.
 *
 * It also makes the Generosity Doctrine legible. "9 value posts per promo" is
 * an abstract rule until you can see `4 / 9` on a screen and understand that
 * the machine is currently paying its dues rather than taking.
 *
 * APPROVE-FIRST IS RESTATED HERE ON PURPOSE. The panel has a button that
 * *drafts* a candidate; nothing on this screen can publish. Saying so in the UI
 * prevents the "wait, did that just tweet?" moment that makes an operator
 * distrust the whole system.
 *
 * NO-COLLISION: a single-column stack of normal-flow blocks. No absolute or
 * fixed positioning. The angle keys are `break-all` so a long key wraps inside
 * its own row rather than widening the card; the ratio meter's fill is a
 * clamped-width child of its track and cannot escape it.
 */

import { useEffect, useState, useCallback } from 'react'
import { Megaphone, Loader2, CheckCircle2 } from 'lucide-react'
import { apiUrl } from '@/lib/apiBase'
import { cn } from '@/lib/utils'

interface PlannerState {
  eligibleCount: number
  totalAngles: number
  nextUp: string | null
  reddit: { allowed: boolean; valuePostsSince: number; needed: number }
  recent: Array<{ angle_key: string; last_used_at: string | null; use_count: number }>
}

export function TricklePanel({ token }: { token: string }) {
  const [state, setState] = useState<PlannerState | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/growth/planner'), {
        headers: { 'x-owner-token': token },
      })
      if (res.ok) setState((await res.json()) as PlannerState)
    } catch {
      /* the dashboard degrades to empty rather than erroring */
    }
  }, [token])

  useEffect(() => {
    void load()
  }, [load])

  const draft = async (platform: 'all' | 'reddit') => {
    setBusy(true)
    setNote(null)
    try {
      const res = await fetch(apiUrl('/growth/evergreen'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-owner-token': token },
        body: JSON.stringify({ platform }),
      })
      const j = (await res.json()) as { emitted: boolean; reason?: string }
      // Reasons are surfaced verbatim rather than smoothed over: "all angles
      // resting" and "daily cap" are CORRECT outcomes, and hiding them would
      // make the restraint look like a malfunction.
      setNote(
        j.emitted
          ? 'Queued for approval. Nothing posted publicly.'
          : `No post: ${(j.reason ?? 'unknown').replace(/_/g, ' ')}`
      )
      void load()
    } catch (e) {
      setNote((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const ratio = state?.reddit
  const ratioPct = ratio
    ? Math.max(0, Math.min(100, (ratio.valuePostsSince / (ratio.valuePostsSince + ratio.needed || 1)) * 100))
    : 0

  return (
    <section
      aria-label="Marketing trickle"
      className="rounded-2xl border border-dark-700 bg-dark-900/60 p-4 sm:p-5"
    >
      <div className="mb-3 flex items-start gap-2.5">
        <Megaphone size={16} className="mt-0.5 shrink-0 text-gold-400" />
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-white">The trickle</h2>
          <p className="mt-0.5 text-xs text-dark-500">
            Approve-first, always. Nothing here can post publicly on its own.
          </p>
        </div>
      </div>

      {!state ? (
        <p className="text-sm text-dark-400">Planner state unavailable.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-dark-800 bg-dark-950/50 p-3">
              <p className="text-[11px] uppercase tracking-wider text-dark-500">Next up</p>
              <p className="mt-1 break-all text-xs font-medium text-white">
                {state.nextUp ?? 'all angles resting'}
              </p>
            </div>
            <div className="rounded-xl border border-dark-800 bg-dark-950/50 p-3">
              <p className="text-[11px] uppercase tracking-wider text-dark-500">Library rested</p>
              <p className="mt-1 text-xs font-medium text-white tabular-nums">
                {state.eligibleCount} / {state.totalAngles} ready
              </p>
            </div>
          </div>

          {/* The Generosity Doctrine, made visible. */}
          {ratio && (
            <div className="mt-3 rounded-xl border border-dark-800 bg-dark-950/50 p-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 text-[11px] uppercase tracking-wider text-dark-500">
                  Reddit — value posts before a promo
                </p>
                <p
                  className={cn(
                    'shrink-0 text-xs font-medium tabular-nums',
                    ratio.allowed ? 'text-emerald-400' : 'text-dark-300'
                  )}
                >
                  {ratio.allowed ? 'promo earned' : `${ratio.needed} to go`}
                </p>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-dark-800">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    ratio.allowed ? 'bg-emerald-400' : 'bg-gold-500/70'
                  )}
                  style={{ width: `${ratio.allowed ? 100 : ratioPct}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-dark-500">
                Nine genuine contributions earn one promotional post. A subreddit is worth years
                and a spammy week ends it.
              </p>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void draft('all')}
              className="rounded-lg border border-dark-700 px-3 py-1.5 text-xs text-dark-200 hover:text-white disabled:opacity-50"
            >
              {busy ? <Loader2 size={12} className="animate-spin" /> : 'Draft a post'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void draft('reddit')}
              className="rounded-lg border border-dark-700 px-3 py-1.5 text-xs text-dark-200 hover:text-white disabled:opacity-50"
            >
              Draft for Reddit
            </button>
          </div>

          {/* Reserved-flow note row, never an overlay — it pushes content down
              rather than covering the buttons above it. */}
          {note && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-dark-400">
              <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-400" />
              <span className="min-w-0">{note}</span>
            </p>
          )}

          {state.recent.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-[11px] uppercase tracking-wider text-dark-500">
                Recently used
              </p>
              <ul className="space-y-1">
                {state.recent.slice(0, 5).map((r) => (
                  <li
                    key={r.angle_key}
                    className="flex items-baseline justify-between gap-3 text-xs"
                  >
                    <span className="min-w-0 break-all text-dark-300">{r.angle_key}</span>
                    <span className="shrink-0 tabular-nums text-dark-500">
                      {r.last_used_at?.slice(0, 10) ?? '—'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  )
}
