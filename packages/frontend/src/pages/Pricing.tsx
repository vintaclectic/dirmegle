/**
 * Pricing — THE VINTA WAY: one price, everything included.
 *
 * The whole page makes a single argument: there is no ladder here. Two cards,
 * Free and DirMegle, and the paid one contains literally everything. No
 * "most popular" badge games, no third decoy tier, no feature held hostage for
 * a higher rung — a tier menu teaches people that what they bought is still
 * incomplete, and that resentment is what the Retention Doctrine says to cut
 * revenue over.
 *
 * Layout note (No-Collision Law): every element lives in its own grid cell or
 * stacked block with explicit spacing. Nothing is absolutely positioned over
 * content. The only overlay is the sticky header, which sits above a scrolling
 * page by design and reserves its own height.
 */

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, Check, Loader2, Sparkles, LogIn } from 'lucide-react'
import { Logo } from '@/components/ui/Logo'
import { useAuthStore } from '@/stores/authStore'
import { useAuthModal } from '@/components/auth'
import { SEO, getBreadcrumbSchema } from '@/components/SEO'
import { billingApi, type PlanView, type BillingStatus } from '@/lib/api'

type Interval = 'monthly' | 'yearly'

function priceLabel(cents: number): string {
  // 777 -> "7.77", 7000 -> "70". Trailing ".00" reads as pedantic on a price.
  const dollars = cents / 100
  return Number.isInteger(dollars) ? `${dollars}` : dollars.toFixed(2)
}

export function Pricing() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()
  const { openLogin } = useAuthModal()

  const [plans, setPlans] = useState<PlanView[]>([])
  const [status, setStatus] = useState<BillingStatus | null>(null)
  const [interval, setInterval] = useState<Interval>('monthly')
  const [loading, setLoading] = useState(true)
  const [checkingOut, setCheckingOut] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    Promise.all([
      billingApi.getPlans().catch(() => ({ plans: [], freeLimits: {} })),
      billingApi.getStatus().catch(() => null),
    ])
      .then(([planData, statusData]) => {
        if (cancelled) return
        setPlans(planData.plans ?? [])
        setStatus(statusData)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const freePlan = plans.find((p) => p.id === 'free')
  const paidPlan = plans.find((p) => p.id !== 'free' && !p.deprecated)

  async function handleUpgrade() {
    if (!isAuthenticated) {
      openLogin()
      return
    }

    setError(null)
    setCheckingOut(true)

    try {
      const { url } = await billingApi.checkout(interval)
      // Full navigation, not a router push — Checkout is Stripe's domain.
      window.location.href = url
    } catch (err) {
      const message =
        (err as { message?: string })?.message ?? 'Could not start checkout.'
      setError(message)
      setCheckingOut(false)
    }
  }

  const yearlySavingsPct =
    paidPlan && paidPlan.priceCents > 0
      ? Math.round(
          (1 - paidPlan.yearlyPriceCents / (paidPlan.priceCents * 12)) * 100
        )
      : 0

  return (
    <div className="min-h-screen bg-dark-950">
      <SEO
        title="Pricing — One price, everything included"
        description="DirMegle pricing: one plan, $7.77/month or $70/year, with every feature included. No tiers, no upsells. Free forever tier available with unlimited matching."
        canonicalUrl="/pricing"
        keywords="dirmegle pricing, video chat subscription, random chat premium, dirmegle plans"
        jsonLd={getBreadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Pricing', url: '/pricing' },
        ])}
      />

      {/* Header — sticky, reserves its own band; content scrolls beneath it. */}
      <header className="border-b border-dark-800 sticky top-0 bg-dark-950/80 backdrop-blur-xl z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <motion.button
            whileHover={{ x: -2 }}
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-dark-400 hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden sm:inline text-sm">Back</span>
          </motion.button>

          <Logo className="h-7 shrink-0" />

          {isAuthenticated ? (
            <button
              onClick={() => navigate('/profile')}
              className="text-sm text-dark-400 hover:text-white transition-colors shrink-0"
            >
              Profile
            </button>
          ) : (
            <button
              onClick={openLogin}
              className="flex items-center gap-2 text-sm text-dark-400 hover:text-white transition-colors shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span className="hidden sm:inline">Sign in</span>
            </button>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        {/* Headline */}
        <div className="text-center max-w-2xl mx-auto">
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-3xl sm:text-5xl font-bold text-white tracking-tight"
          >
            One price. Everything.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="mt-4 text-base sm:text-lg text-dark-400 leading-relaxed"
          >
            No tiers to climb. No feature held back for a higher plan. You either
            use DirMegle free, or you get all of it — for less than a coffee.
          </motion.p>
        </div>

        {/* Interval toggle — its own row, never overlapping the cards. */}
        <div className="mt-8 sm:mt-10 flex justify-center">
          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-dark-900 border border-dark-800"
          >
            {(['monthly', 'yearly'] as Interval[]).map((value) => (
              <button
                key={value}
                onClick={() => setInterval(value)}
                aria-pressed={interval === value}
                className={`px-4 sm:px-5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  interval === value
                    ? 'bg-gold-500 text-dark-950'
                    : 'text-dark-400 hover:text-white'
                }`}
              >
                {value === 'monthly' ? 'Monthly' : 'Yearly'}
              </button>
            ))}
          </div>
        </div>

        {yearlySavingsPct > 0 && (
          <p className="mt-3 text-center text-sm text-gold-500">
            Yearly saves {yearlySavingsPct}% — about two months free.
          </p>
        )}

        {/* Cards */}
        {loading ? (
          <div className="mt-12 flex justify-center">
            <Loader2 className="w-6 h-6 text-gold-500 animate-spin" />
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Free */}
            {freePlan && (
              <section className="rounded-2xl border border-dark-800 bg-dark-900/50 p-6 sm:p-8 flex flex-col h-full">
                <h2 className="text-xl font-semibold text-white">{freePlan.name}</h2>
                <p className="mt-1 text-sm text-dark-400">{freePlan.tagline}</p>

                <div className="mt-6 flex items-baseline gap-1">
                  <span className="text-4xl font-bold text-white">$0</span>
                  <span className="text-dark-400 text-sm">forever</span>
                </div>

                <ul className="mt-6 space-y-3 flex-1">
                  {freePlan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-dark-500 shrink-0 mt-0.5" />
                      <span className="text-sm text-dark-300 leading-relaxed">
                        {feature}
                      </span>
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => navigate(isAuthenticated ? '/lobby' : '/auth')}
                  className="mt-8 w-full py-3 rounded-xl border border-dark-700 text-white font-medium hover:bg-dark-800 transition-colors"
                >
                  {isAuthenticated ? 'Start matching' : 'Get started free'}
                </button>
              </section>
            )}

            {/* Paid — the only thing being sold. */}
            {paidPlan && (
              <section className="relative rounded-2xl border border-gold-500/40 bg-gradient-glass-gold p-6 sm:p-8 flex flex-col h-full shadow-glass-gold">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-gold-500 shrink-0" />
                  <h2 className="text-xl font-semibold text-white">
                    {paidPlan.name}
                  </h2>
                </div>
                <p className="mt-1 text-sm text-dark-300">{paidPlan.tagline}</p>

                <div className="mt-6 flex items-baseline gap-1 flex-wrap">
                  <span className="text-4xl font-bold text-white">
                    $
                    {priceLabel(
                      interval === 'yearly'
                        ? paidPlan.yearlyPriceCents
                        : paidPlan.priceCents
                    )}
                  </span>
                  <span className="text-dark-400 text-sm">
                    /{interval === 'yearly' ? 'year' : 'month'}
                  </span>
                </div>

                <ul className="mt-6 space-y-3 flex-1">
                  {paidPlan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-gold-500 shrink-0 mt-0.5" />
                      <span className="text-sm text-white/90 leading-relaxed">
                        {feature}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Error sits in its own block above the button — never over it. */}
                {error && (
                  <p className="mt-6 text-sm text-rose-400 leading-relaxed">
                    {error}
                  </p>
                )}

                {status && !status.enabled ? (
                  <div className="mt-8">
                    <button
                      disabled
                      className="w-full py-3 rounded-xl bg-dark-800 text-dark-500 font-medium cursor-not-allowed"
                    >
                      Checkout opening soon
                    </button>
                    <p className="mt-2 text-xs text-dark-500 text-center">
                      Payments aren't switched on yet — everything else works.
                    </p>
                  </div>
                ) : (
                  <button
                    onClick={handleUpgrade}
                    disabled={checkingOut}
                    className="mt-8 w-full py-3 rounded-xl bg-gold-500 text-dark-950 font-semibold hover:bg-gold-400 transition-colors disabled:opacity-60 disabled:cursor-wait flex items-center justify-center gap-2"
                  >
                    {checkingOut ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Opening checkout…
                      </>
                    ) : isAuthenticated ? (
                      'Get everything'
                    ) : (
                      'Sign in to upgrade'
                    )}
                  </button>
                )}

                <p className="mt-3 text-xs text-dark-400 text-center leading-relaxed">
                  Cancel anytime in one click. No contract, no phone call.
                </p>
              </section>
            )}
          </div>
        )}

        {/* The honesty note — the reason people trust the price. */}
        <section className="mt-12 sm:mt-16 max-w-2xl mx-auto rounded-2xl border border-dark-800 bg-dark-900/30 p-6 sm:p-8">
          <h3 className="text-lg font-semibold text-white">
            What money can never buy here
          </h3>
          <p className="mt-3 text-sm text-dark-400 leading-relaxed">
            Karma, tiers, and badges are <strong className="text-dark-200">earned</strong>,
            never sold. A paying member still starts at newbie and still has to
            show up to reach legend — and a free member keeps every badge they
            earned, forever. Paying changes what you can <em>do</em>; it never
            changes what you've <em>done</em>.
          </p>
          <p className="mt-3 text-sm text-dark-400 leading-relaxed">
            That split is deliberate. If status were purchasable, every badge in
            the product would be meaningless — including yours.
          </p>
        </section>
      </main>
    </div>
  )
}

export default Pricing
