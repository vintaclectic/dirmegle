/**
 * Growth — the owner's dashboard. Vinta's view of whether the machine works.
 *
 * THE DESIGN THESIS
 * -----------------
 * Most growth dashboards fail by showing twenty numbers with equal weight, so
 * the operator reads none of them. This one has a strict hierarchy built around
 * one question: **is the room filling up, and is the loop paying for itself?**
 *
 *   TIER 1 (hero)     — active now + today's peak. The concurrency ratchet. This
 *                       is the number the directive is actually about.
 *   TIER 2 (k)        — the viral coefficient, stated in plain language with a
 *                       verdict, because "k = 0.34" means nothing without
 *                       "growth needs paid help until this passes 1.0".
 *   TIER 3 (funnel)   — signups, retention, channels. The diagnostics you read
 *                       only once tier 1 or 2 looks wrong.
 *
 * AUTH: gated on the owner token, held in sessionStorage only (never
 * localStorage — a long-lived admin credential surviving a browser restart is
 * how those tokens leak). It is sent as `x-owner-token` on every request; there
 * is no cookie and therefore no CSRF surface here.
 *
 * NO-COLLISION: a single-column stack of independent sections, each with its own
 * padding, on a responsive grid that goes 1-col at 320px, 2-col at 640px, 4-col
 * at 1024px. No fixed or absolute positioning anywhere on this page except the
 * chart's own SVG internals, which are bounded by their viewBox. Long numbers
 * use tabular-nums and truncate rather than wrap, and the channel table scrolls
 * horizontally inside its own container instead of pushing the page wide.
 */

import { useEffect, useState, useCallback } from 'react'
import {
  Users, TrendingUp, Zap, Radio, RefreshCw,
  ArrowUpRight, ArrowDownRight, Minus, Megaphone, Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { apiUrl } from '@/lib/apiBase'
import { cn } from '@/lib/utils'
import { SEO } from '@/components/SEO'
import { FunnelPanel, TricklePanel } from '@/components/growth'

const TOKEN_KEY = 'dirmegle:ownerToken'

interface Snapshot {
  activeNow: number
  peakToday: number
  peakAllTime: number
  totalUsers: number
  signupsToday: number
  signupsYesterday: number
  signups7d: number
  signups30d: number
  signupGrowthRate: number
  matchesToday: number
  matches7d: number
  viralK: number
  invitesPerUser: number
  inviteConversion: number
  d1Retention: number
  d7Retention: number
  byChannel: { channel: string; signups: number; qualified: number }[]
  nextUserMilestone: number | null
  nextConcurrentMilestone: number | null
  computedAt: string
}

interface CurvePoint { t: string; active: number; inMatch: number }

export function Growth() {
  const [token, setToken] = useState<string>(() => {
    try {
      return sessionStorage.getItem(TOKEN_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [input, setInput] = useState('')
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [curve, setCurve] = useState<CurvePoint[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [posting, setPosting] = useState(false)
  const [postResult, setPostResult] = useState<string | null>(null)

  const load = useCallback(async (t: string) => {
    if (!t) return
    setLoading(true)
    setError(null)
    try {
      const headers = { 'x-owner-token': t }
      const [sRes, cRes] = await Promise.all([
        fetch(apiUrl('/growth/dashboard'), { headers }),
        fetch(apiUrl('/growth/curve?hours=24'), { headers }),
      ])
      if (sRes.status === 401) {
        setError('That token was rejected.')
        setToken('')
        try { sessionStorage.removeItem(TOKEN_KEY) } catch { /* noop */ }
        return
      }
      if (!sRes.ok) {
        setError('Could not load the dashboard.')
        return
      }
      setSnap((await sRes.json()) as Snapshot)
      if (cRes.ok) {
        const cj = await cRes.json()
        setCurve((cj?.points ?? []) as CurvePoint[])
      }
    } catch {
      setError('Could not reach the API.')
    } finally {
      setLoading(false)
    }
  }, [])

  // Auto-refresh every 30s. The dashboard's whole value is being live during a
  // launch; a stale number is the one thing it must never show.
  useEffect(() => {
    if (!token) return
    void load(token)
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void load(token)
    }, 30_000)
    return () => clearInterval(id)
  }, [token, load])

  const signIn = () => {
    const t = input.trim()
    if (!t) return
    try { sessionStorage.setItem(TOKEN_KEY, t) } catch { /* noop */ }
    setToken(t)
    setInput('')
  }

  const trickle = async () => {
    setPosting(true)
    setPostResult(null)
    try {
      const res = await fetch(apiUrl('/growth/trickle'), {
        method: 'POST',
        headers: { 'x-owner-token': token },
      })
      const j = await res.json()
      setPostResult(
        j?.emitted
          ? 'Queued for approval in DirCoMedia.'
          : `Nothing queued (${j?.reason ?? 'unknown'}).`
      )
    } catch {
      setPostResult('Could not reach the broadcast spine.')
    } finally {
      setPosting(false)
    }
  }

  // ---- Token gate ---------------------------------------------------------
  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-dark-950 px-4">
        <SEO title="Growth" description="Owner dashboard." noindex />
        <div className="w-full max-w-sm rounded-2xl border border-dark-700 bg-dark-900/60 p-6">
          <h1 className="mb-1 text-lg font-semibold text-white">Growth</h1>
          <p className="mb-4 text-sm text-dark-400">Owner token required.</p>
          <Input
            type="password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && signIn()}
            placeholder="x-owner-token"
            autoFocus
          />
          <Button onClick={signIn} fullWidth size="lg" className="mt-3 min-h-[44px]">
            Open dashboard
          </Button>
          {error && <p role="alert" className="mt-3 text-xs text-rose-400">{error}</p>}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-dark-950 px-4 py-6 sm:px-6 lg:px-8">
      <SEO title="Growth" description="Owner dashboard." noindex />

      {/* Header. Wraps on mobile so the button never overlaps the title. */}
      <header className="mx-auto mb-6 flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-white sm:text-2xl">Growth</h1>
          {snap && (
            <p className="text-xs text-dark-500">
              updated {new Date(snap.computedAt).toLocaleTimeString()}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            onClick={() => void load(token)}
            variant="secondary"
            size="md"
            className="min-h-[44px]"
            leftIcon={<RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />}
          >
            Refresh
          </Button>
          <Button
            onClick={trickle}
            variant="outline"
            size="md"
            loading={posting}
            className="min-h-[44px]"
            leftIcon={<Megaphone className="h-4 w-4" />}
          >
            Draft a post
          </Button>
        </div>
      </header>

      {postResult && (
        <div className="mx-auto mb-4 max-w-6xl rounded-lg border border-primary-500/30 bg-primary-500/10 px-3 py-2 text-sm text-primary-200">
          {postResult}
        </div>
      )}
      {error && (
        <div role="alert" className="mx-auto mb-4 max-w-6xl rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {error}
        </div>
      )}

      {!snap ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary-400" />
        </div>
      ) : (
        <div className="mx-auto flex max-w-6xl flex-col gap-6">
          {/* TIER 1 — the concurrency ratchet. */}
          <section aria-label="Live concurrency" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              icon={Radio}
              label="Active now"
              value={snap.activeNow}
              tone="live"
              hint={`peak today ${snap.peakToday.toLocaleString()}`}
            />
            <Stat
              icon={TrendingUp}
              label="All-time peak"
              value={snap.peakAllTime}
              hint={snap.nextConcurrentMilestone ? `next ${snap.nextConcurrentMilestone.toLocaleString()}` : 'top of ladder'}
            />
            <Stat
              icon={Users}
              label="Total users"
              value={snap.totalUsers}
              hint={snap.nextUserMilestone ? `next ${snap.nextUserMilestone.toLocaleString()}` : 'top of ladder'}
            />
            <Stat
              icon={Zap}
              label="Chats today"
              value={snap.matchesToday}
              hint={`${snap.matches7d.toLocaleString()} in 7d`}
            />
          </section>

          {/* Concurrency curve. */}
          <section aria-label="Concurrency over 24 hours" className="rounded-2xl border border-dark-700 bg-dark-900/60 p-4">
            <h2 className="mb-3 text-sm font-semibold text-white">Last 24 hours</h2>
            <Sparkline points={curve} />
          </section>

          {/* TIER 2 — the viral coefficient, with a verdict. */}
          <section aria-label="Viral loop" className="rounded-2xl border border-dark-700 bg-dark-900/60 p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-semibold text-white">The loop</h2>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl font-bold tabular-nums text-white">
                k = {snap.viralK.toFixed(2)}
              </span>
              <span className={cn('text-sm font-medium', kTone(snap.viralK))}>
                {kVerdict(snap.viralK)}
              </span>
            </div>
            <p className="mt-2 max-w-prose text-sm text-dark-300">
              Each active user sends{' '}
              <strong className="text-white">{snap.invitesPerUser.toFixed(2)}</strong> invites,
              and{' '}
              <strong className="text-white">{(snap.inviteConversion * 100).toFixed(0)}%</strong>{' '}
              of arrivals become real users.
              {snap.viralK < 1
                ? ' Below 1.0, acquisition still needs a push from outside the loop.'
                : ' Above 1.0, every cohort recruits more than itself.'}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Mini label="Signups today" value={snap.signupsToday.toLocaleString()} delta={snap.signupGrowthRate} />
              <Mini label="7-day signups" value={snap.signups7d.toLocaleString()} />
              <Mini label="D1 return" value={`${(snap.d1Retention * 100).toFixed(0)}%`} />
              <Mini label="D7 return" value={`${(snap.d7Retention * 100).toFixed(0)}%`} />
            </div>
          </section>

          {/* TIER 3 — channels. */}
          <section aria-label="Acquisition channels" className="rounded-2xl border border-dark-700 bg-dark-900/60 p-4 sm:p-5">
            <h2 className="mb-1 text-sm font-semibold text-white">Where they came from</h2>
            <p className="mb-3 text-xs text-dark-500">
              Last 30 days. &ldquo;Real&rdquo; means they actually used the product.
            </p>
            {snap.byChannel.length === 0 ? (
              <p className="text-sm text-dark-400">No attributed signups yet.</p>
            ) : (
              // Horizontal scroll INSIDE this box, so a wide table can never
              // push the page layout out at 320px.
              <div className="-mx-1 overflow-x-auto px-1">
                <table className="w-full min-w-[420px] text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-dark-500">
                      <th className="pb-2 font-medium">Channel</th>
                      <th className="pb-2 text-right font-medium">Signups</th>
                      <th className="pb-2 text-right font-medium">Real</th>
                      <th className="pb-2 text-right font-medium">Quality</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snap.byChannel.map((c) => {
                      const q = c.signups > 0 ? c.qualified / c.signups : 0
                      return (
                        <tr key={c.channel} className="border-t border-dark-800">
                          <td className="py-2 capitalize text-dark-100">{c.channel}</td>
                          <td className="py-2 text-right tabular-nums text-white">{c.signups.toLocaleString()}</td>
                          <td className="py-2 text-right tabular-nums text-dark-300">{c.qualified.toLocaleString()}</td>
                          <td className={cn('py-2 text-right tabular-nums font-medium', q >= 0.5 ? 'text-emerald-400' : q >= 0.2 ? 'text-amber-400' : 'text-rose-400')}>
                            {(q * 100).toFixed(0)}%
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/*
            TIER 3 — the conversion funnel and the marketing engine.

            These sit below channels deliberately. Tier 1 asks "is the room
            filling?", tier 2 asks "does the loop pay for itself?", and only
            when one of those looks wrong do you come down here to find out
            WHERE it is broken and what the machine is currently saying about
            it. Each is an independent normal-flow section with its own padding,
            so nothing here can collide with the sections above at any width.
          */}
          <FunnelPanel token={token} />
          <TricklePanel token={token} />
        </div>
      )}
    </div>
  )
}

/** Verdict language for k. Plain English beats a bare ratio every time. */
function kVerdict(k: number): string {
  if (k >= 1) return 'compounding'
  if (k >= 0.5) return 'close — halve the friction'
  if (k >= 0.15) return 'assisting, not compounding'
  return 'the loop is cosmetic'
}
function kTone(k: number): string {
  if (k >= 1) return 'text-emerald-400'
  if (k >= 0.5) return 'text-amber-400'
  return 'text-rose-400'
}

function Stat({
  icon: Icon, label, value, hint, tone,
}: {
  icon: typeof Users
  label: string
  value: number
  hint?: string
  tone?: 'live'
}) {
  return (
    <div className="rounded-2xl border border-dark-700 bg-dark-900/60 p-3 sm:p-4">
      <div className="mb-1.5 flex items-center gap-2">
        {tone === 'live' ? (
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
        ) : (
          <Icon className="h-4 w-4 shrink-0 text-primary-400" aria-hidden="true" />
        )}
        <span className="truncate text-xs font-medium uppercase tracking-wider text-dark-400">
          {label}
        </span>
      </div>
      <p className="text-2xl font-bold tabular-nums text-white sm:text-3xl">
        {value.toLocaleString()}
      </p>
      {hint && <p className="mt-0.5 truncate text-xs text-dark-500">{hint}</p>}
    </div>
  )
}

function Mini({ label, value, delta }: { label: string; value: string; delta?: number }) {
  const Arrow = delta === undefined ? null : delta > 1 ? ArrowUpRight : delta < 1 ? ArrowDownRight : Minus
  const tone = delta === undefined ? '' : delta > 1 ? 'text-emerald-400' : delta < 1 ? 'text-rose-400' : 'text-dark-400'
  return (
    <div className="rounded-xl border border-dark-800 bg-dark-950/50 p-3">
      <p className="mb-1 truncate text-[11px] uppercase tracking-wider text-dark-500">{label}</p>
      <p className="flex items-center gap-1 text-lg font-semibold tabular-nums text-white">
        {value}
        {Arrow && <Arrow className={cn('h-4 w-4 shrink-0', tone)} aria-hidden="true" />}
      </p>
    </div>
  )
}

/**
 * Sparkline — a dependency-free SVG area chart.
 *
 * Hand-rolled rather than pulling in a charting library: this is one series of
 * at most 1,440 points, and a chart library would add ~100KB to the bundle of a
 * page only one person ever opens. The viewBox with
 * `preserveAspectRatio="none"` makes it fluidly responsive at every width
 * without measuring the container, so it can never overflow its box.
 */
function Sparkline({ points }: { points: CurvePoint[] }) {
  if (points.length < 2) {
    return (
      <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-dark-700">
        <p className="text-xs text-dark-500">Not enough samples yet.</p>
      </div>
    )
  }

  const W = 1000
  const H = 200
  const max = Math.max(...points.map((p) => p.active), 1)
  const step = W / (points.length - 1)

  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(H - (p.active / max) * H).toFixed(1)}`)
    .join(' ')
  const area = `${line} L${W},${H} L0,${H} Z`

  const peak = Math.max(...points.map((p) => p.active))

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-32 w-full sm:h-40"
        role="img"
        aria-label={`Concurrency over the last 24 hours. Peak ${peak} users.`}
      >
        <defs>
          <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(234 179 8)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="rgb(234 179 8)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#growthFill)" />
        <path
          d={line}
          fill="none"
          stroke="rgb(234 179 8)"
          strokeWidth="2"
          // Non-scaling stroke keeps the line 2px regardless of the aspect
          // distortion introduced by preserveAspectRatio="none".
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </svg>
      <div className="mt-1.5 flex items-center justify-between text-[11px] text-dark-500">
        <span>24h ago</span>
        <span className="tabular-nums">peak {peak.toLocaleString()}</span>
        <span>now</span>
      </div>
    </div>
  )
}

export default Growth
