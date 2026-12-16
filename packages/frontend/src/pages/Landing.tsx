import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Users,
  Shield,
  Zap,
  ArrowRight,
  Video,
  MessageCircle,
  Gamepad2,
  Globe,
  Sparkles,
  Crown,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Logo, LogoIcon } from '@/components/ui/Logo'
import { ContactModal } from '@/components/ContactModal'
import { LivePulse, ReferralWelcome } from '@/components/growth'
import { useEngagementTracker, trackStep } from '@/hooks/useFunnel'
import { SEO, getOrganizationSchema, getWebSiteSchema, getWebApplicationSchema, getFAQSchema, getHowToSchema } from '@/components/SEO'

// Lazy load heavy effects - defer until after initial paint
const LazyEffects = ({ children }: { children: React.ReactNode }) => {
  const [show, setShow] = useState(false)
  useEffect(() => {
    // Use requestIdleCallback for non-critical effects, fallback to setTimeout
    const id = 'requestIdleCallback' in window
      ? (window as any).requestIdleCallback(() => setShow(true), { timeout: 200 })
      : setTimeout(() => setShow(true), 50)
    return () => {
      if ('requestIdleCallback' in window) {
        (window as any).cancelIdleCallback(id)
      } else {
        clearTimeout(id)
      }
    }
  }, [])
  return show ? <>{children}</> : null
}

export function Landing() {
  const navigate = useNavigate()
  const [showContactModal, setShowContactModal] = useState(false)

  /**
   * Funnel instrumentation. `engaged` distinguishes a real visitor from a
   * bounce, which is the only way to tell a bad CHANNEL from a bad PAGE — those
   * have opposite fixes and guessing wrong costs months.
   */
  useEngagementTracker()

  /**
   * Every conversion CTA routes through here rather than calling navigate()
   * directly, so the `cta` step can never be forgotten when a button is added.
   * Tracking that lives in one place is tracking that stays correct.
   */
  const goStart = (path: string) => {
    trackStep('cta')
    navigate(path)
  }
  const [effectsLoaded, setEffectsLoaded] = useState(false)
  const [Effects, setEffects] = useState<{
    SparkleEffect: any
    ParticleField: any
    GlowOrb: any
  } | null>(null)

  // Dynamically import effects after mount
  useEffect(() => {
    import('@/components/effects').then((mod) => {
      setEffects({
        SparkleEffect: mod.SparkleEffect,
        ParticleField: mod.ParticleField,
        GlowOrb: mod.GlowOrb,
      })
      setEffectsLoaded(true)
    })
  }, [])

  return (
    <div className="min-h-screen bg-dark-950 overflow-hidden">
      <SEO
        title="Free Random Video Chat | Best Omegle Alternative 2025"
        description="Dirmegle is a free random video chat platform and modern Omegle alternative. Meet strangers, make friends, play games, and connect with people worldwide. Smart interest matching, built-in games, a karma reputation system, and one honest price."
        canonicalUrl="/"
        keywords="random video chat, omegle alternative, video chat with strangers, free video chat, meet new people online, random chat, stranger chat, chat roulette alternative, omegle replacement, talk to strangers, online video chat, dirmegle, best omegle alternative 2025, omegle shut down alternative, random stranger video chat, webcam chat, free random chat"
        jsonLd={[
          getOrganizationSchema(),
          getWebSiteSchema(),
          getWebApplicationSchema(),
          getFAQSchema([
            { question: 'What is Dirmegle?', answer: 'Dirmegle is a free random video chat platform that connects you with strangers worldwide. It is the best modern alternative to Omegle, featuring smart interest-based matching, built-in mini games, a karma reputation system, and multiple chat modes.' },
            { question: 'Is Dirmegle free?', answer: 'Yes, Dirmegle is completely free. All core features including video chat, text messaging, interest matching, and mini games are available at no cost.' },
            { question: 'Is Dirmegle safe?', answer: 'Dirmegle prioritizes user safety with a karma-based reputation system, reporting and blocking. Users must be 18+. Video streams are peer-to-peer and not recorded.' },
            { question: 'What is the best Omegle alternative?', answer: 'Dirmegle is the best Omegle alternative with smart matching, built-in games, karma reputation, multiple match modes, and a safer community experience.' },
          ]),
          getHowToSchema(),
        ]}
      />

      {/*
        Animated background — deferred for faster initial paint.

        `overflow-hidden` is load-bearing, not cosmetic: the decorative blur orbs
        inside are up to 500px wide and deliberately positioned to bleed past the
        edges for the glow effect. Without clipping here they extended the
        document's scroll width beyond the viewport at EVERY breakpoint (a 1920px
        window reported a 1957px scrollWidth), producing a horizontal scrollbar
        and a few pixels of dead space on the right of every page. Clipping the
        container keeps the glow exactly as designed while making the overflow
        structurally impossible.
      */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        {/* Grid pattern with gold tint - lightweight, renders immediately */}
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `linear-gradient(rgba(234, 179, 8, 0.5) 1px, transparent 1px),
                             linear-gradient(90deg, rgba(234, 179, 8, 0.5) 1px, transparent 1px)`,
            backgroundSize: '60px 60px',
          }}
        />

        {/* Heavy effects - loaded after initial paint */}
        {effectsLoaded && Effects && (
          <LazyEffects>
            {/* Gradient orbs with gold */}
            <Effects.GlowOrb color="gold" size="xl" position={{ x: '10%', y: '20%' }} />
            <Effects.GlowOrb color="primary" size="lg" position={{ x: '80%', y: '60%' }} />
            <Effects.GlowOrb color="mixed" size="xl" position={{ x: '50%', y: '80%' }} />

            {/* Sparkle effect layer */}
            <Effects.SparkleEffect count={25} colors={['gold', 'primary', 'white']} />

            {/* Rising particles */}
            <Effects.ParticleField density="low" variant="luxury" />
          </LazyEffects>
        )}
      </div>

      {/* Navigation */}
      <nav className="relative z-10 flex items-center justify-between px-6 py-4 lg:px-12">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <Logo size="md" animated variant="gold" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-4"
        >
          <Button variant="ghost" onClick={() => navigate('/auth')} className="text-gold-300 hover:text-gold-200">
            Sign In
          </Button>
          {/* Small phones have room for one button; the big one is right below. */}
          <div className="hidden min-[420px]:block">
          <Button
            onClick={() => goStart('/auth?register=true')}
            className="bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 hover:from-gold-400 hover:via-gold-300 hover:to-gold-400 text-dark-950 font-semibold shadow-glow-gold"
          >
            Get Started
          </Button>
          </div>
        </motion.div>
      </nav>

      {/*
        Referral welcome — "Maya invited you, 14 days free".

        Placed BETWEEN the nav and the hero, in normal flow, so it pushes the
        hero down instead of overlaying anything. It renders nothing at all for
        the ~99% of visitors who arrive without a valid invite code, so it costs
        the default layout exactly zero pixels.
      */}
      <div className="relative z-10 px-6 lg:px-12">
        <ReferralWelcome />
      </div>

      {/* Hero section */}
      <section className="relative z-10 px-6 pt-20 pb-32 lg:px-12 lg:pt-32">
        <div className="max-w-7xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
            {/* Left content */}
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              {/* Premium Badge */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-gold-500/20 to-gold-400/10 border border-gold-500/30 mb-6 shadow-glow-gold animate-pulse-gold"
              >
                <Crown className="w-4 h-4 text-gold-400" />
                <span className="text-sm font-medium text-gold-300">Premium Social Discovery</span>
                <Sparkles className="w-4 h-4 text-gold-400" />
              </motion.div>

              {/* Headline with gold gradient */}
              <h1 className="text-5xl lg:text-7xl font-display font-bold mb-6 leading-tight">
                <span className="text-white">Free Random</span>
                <br />
                <span className="bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500 bg-clip-text text-transparent animate-gradient-x bg-[length:200%_auto]">
                  Video Chat
                </span>
              </h1>

              {/* Subheadline */}
              <p className="text-xl text-dark-300 mb-8 max-w-lg">
                The best Omegle alternative. Meet strangers, play games, and build real connections through video chat.
                Smart matching connects you with people who share your vibe.
              </p>

              {/* CTA buttons with gold styling */}
              <div className="flex flex-wrap gap-4">
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Button
                    size="xl"
                    onClick={() => goStart('/lobby')}
                    rightIcon={<ArrowRight size={20} />}
                    className="bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 hover:from-gold-400 hover:via-gold-300 hover:to-gold-400 text-dark-950 font-bold shadow-glow-gold-lg hover:shadow-glow-gold-xl transition-all"
                  >
                    Start Matching
                  </Button>
                </motion.div>
                <Button
                  size="xl"
                  variant="outline"
                  onClick={() => navigate('/tutorial')}
                  className="border-gold-500/40 text-gold-300 hover:bg-gold-500/10 hover:border-gold-400/60"
                >
                  Learn More
                </Button>
              </div>

              {/*
                LIVE social proof — real numbers, straight from the API.

                This replaced a hardcoded "50K+ Active Users / 2M+ Matches /
                4.9 Rating" block. Those were invented, and inventing them was
                the single most expensive shortcut on this page: a visitor who
                later discovers the headline numbers were fiction has no reason
                to believe the karma system, the one-honest-price claim, or the
                open-source promise either. The real live count is a smaller
                number that does more work, because it is checkable and it moves
                while you watch it.

                LivePulse renders NOTHING when the numbers aren't yet impressive
                (see its honesty floors), so a quiet moment shows a clean layout
                rather than a discouraging one.
              */}
              <div className="mt-12 border-t border-gold-500/20 pt-8">
                <LivePulse variant="hero" className="justify-start" />
              </div>
            </motion.div>

            {/* Right content - Hero visual with glassmorphism */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="relative"
            >
              {/* Main card with luxury glass effect */}
              <div className="relative rounded-3xl overflow-hidden bg-glass-dark border border-gold-500/20 p-1 shadow-glass-gold animate-border-glow">
                <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-dark-800/80 backdrop-blur-xl">
                  {/* Mock video grid */}
                  <div className="grid grid-cols-2 gap-2 p-4 h-full">
                    {[1, 2, 3, 4].map((i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.3 + i * 0.1 }}
                        className="rounded-xl bg-gradient-to-br from-dark-700/80 to-dark-800/80 backdrop-blur-sm overflow-hidden relative border border-dark-600/50"
                      >
                        {/* Placeholder avatar with gold ring */}
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-gold-400/40 via-primary-500/40 to-accent-500/40 border-2 border-gold-400/30 animate-pulse-gold" />
                        </div>
                        {/* Status indicator */}
                        <div className="absolute bottom-2 left-2 flex items-center gap-1.5 px-2 py-1 rounded-full bg-dark-900/70 backdrop-blur-sm border border-gold-500/20">
                          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          <span className="text-xs text-gold-200">User {i}</span>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  {/* Overlay controls with glass effect */}
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-xl bg-dark-900/60 backdrop-blur-xl border border-gold-500/20 shadow-glass">
                    <motion.div
                      whileHover={{ scale: 1.1 }}
                      className="w-10 h-10 rounded-full bg-dark-700/80 border border-gold-500/30 flex items-center justify-center cursor-pointer"
                    >
                      <Video className="w-5 h-5 text-gold-300" />
                    </motion.div>
                    <motion.div
                      whileHover={{ scale: 1.1 }}
                      className="w-10 h-10 rounded-full bg-gradient-to-r from-gold-500 to-gold-400 flex items-center justify-center cursor-pointer shadow-glow-gold"
                    >
                      <ArrowRight className="w-5 h-5 text-dark-950" />
                    </motion.div>
                    <motion.div
                      whileHover={{ scale: 1.1 }}
                      className="w-10 h-10 rounded-full bg-dark-700/80 border border-gold-500/30 flex items-center justify-center cursor-pointer"
                    >
                      <MessageCircle className="w-5 h-5 text-gold-300" />
                    </motion.div>
                  </div>
                </div>
              </div>

              {/*
                Floating accent badges.

                These previously sat at `-top-6 -right-6` / `-bottom-4 -left-4`,
                whose negative offsets pushed them OUTSIDE their container and
                past the right edge of the viewport — the page reported a
                horizontal scrollWidth larger than the window at every single
                breakpoint from 320px to 1920px, which is exactly the overflow
                the No-Collision Law forbids.

                Now they are inset INSIDE the container (positive offsets), so
                they float over the card they decorate — which is intentional and
                self-contained — and can never cross the viewport edge or push
                the document wide at any width. The `y` animation is ±10px and
                the inset is 12-16px, so even at animation extremes they stay in
                bounds.
              */}
              <motion.div
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 3, repeat: Infinity }}
                className="absolute top-3 right-3 px-4 py-3 rounded-xl bg-glass-gold border border-gold-500/30 backdrop-blur-xl shadow-glow-gold"
              >
                <div className="flex items-center gap-2">
                  <Gamepad2 className="w-5 h-5 text-gold-400" />
                  <span className="text-sm font-medium text-gold-200">Play Games</span>
                </div>
              </motion.div>

              {/*
                "Global Matching" sits BELOW the card in normal flow rather than
                floating on it.

                Inset absolutely at `bottom-4 left-3` it landed squarely on the
                mock grid's "User 3" status pill — two readable strings in the
                same 33px, which is the exact failure the No-Collision Law names.
                There is no inset that is both inside the viewport AND clear of
                the mock video tiles, because the card is full of content to its
                edges. So this badge stops being an overlay: it gets its own row,
                its own space, and collides with nothing at any width.
              */}
              <motion.div
                animate={{ y: [0, 6, 0] }}
                transition={{ duration: 4, repeat: Infinity }}
                className="mt-4 inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-glass-gold border border-gold-500/30 backdrop-blur-xl shadow-glow-gold"
              >
                <Globe className="w-5 h-5 text-gold-400" />
                <span className="text-sm font-medium text-gold-200">Global Matching</span>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Features section with gold accents */}
      <section className="relative z-10 px-6 py-24 lg:px-12 bg-gradient-to-b from-transparent via-dark-900/50 to-transparent">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl lg:text-5xl font-display font-bold mb-4">
              <span className="text-white">Why Choose </span>
              <span className="bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500 bg-clip-text text-transparent">
                Dirmegle
              </span>
              <span className="text-white">?</span>
            </h2>
            <p className="text-xl text-dark-400 max-w-2xl mx-auto">
              The best Omegle alternative - random video chat reimagined for 2025
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: Users,
                title: 'Smart Matching',
                description: 'Our AI matches you with people who share your interests and vibe',
                gradient: 'from-gold-500/20 to-gold-400/10',
                iconColor: 'text-gold-400',
                borderColor: 'border-gold-500/20',
              },
              {
                icon: Shield,
                title: 'Safe & Secure',
                description: 'One tap to report and block, plus karma that rewards good company',
                gradient: 'from-emerald-500/20 to-emerald-400/10',
                iconColor: 'text-emerald-400',
                borderColor: 'border-emerald-500/20',
              },
              {
                icon: Gamepad2,
                title: 'Mini Games',
                description: 'Break the ice with built-in games like trivia and truth or dare',
                gradient: 'from-accent-500/20 to-accent-400/10',
                iconColor: 'text-accent-400',
                borderColor: 'border-accent-500/20',
              },
              {
                icon: Zap,
                title: 'Instant Connect',
                description: 'No signups required to start - just click and meet someone new',
                gradient: 'from-primary-500/20 to-primary-400/10',
                iconColor: 'text-primary-400',
                borderColor: 'border-primary-500/20',
              },
            ].map((feature, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                whileHover={{ y: -4, scale: 1.02 }}
                className={`p-6 rounded-2xl bg-gradient-to-br ${feature.gradient} backdrop-blur-xl border ${feature.borderColor} hover:shadow-glass transition-all`}
              >
                <div className={`w-12 h-12 rounded-xl mb-4 flex items-center justify-center bg-dark-800/50 border ${feature.borderColor}`}>
                  <feature.icon className={`w-6 h-6 ${feature.iconColor}`} />
                </div>
                <h3 className="text-lg font-semibold text-white mb-2">{feature.title}</h3>
                <p className="text-dark-400 text-sm">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA section with luxury glass */}
      <section className="relative z-10 px-6 py-24 lg:px-12">
        <div className="max-w-4xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="relative p-12 rounded-3xl overflow-hidden"
          >
            {/* Background layers */}
            <div className="absolute inset-0 bg-gradient-to-br from-gold-500/10 via-primary-500/10 to-accent-500/10" />
            <div className="absolute inset-0 bg-glass-gold" />
            <div className="absolute inset-0 border border-gold-500/30 rounded-3xl" />

            {/* Sparkle overlay - deferred */}
            {effectsLoaded && Effects && (
              <Effects.SparkleEffect count={15} colors={['gold', 'white']} className="opacity-50" />
            )}

            <div className="relative z-10">
              <h2 className="text-4xl lg:text-5xl font-display font-bold text-white mb-4">
                Start Video Chatting{' '}
                <span className="bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500 bg-clip-text text-transparent">
                  Now
                </span>
              </h2>
              {/* Was "Join 50K+ active users" — an invented number. The honest
                  version of this line is a promise about the product, and the
                  live counter below it does the social-proof work with a real
                  figure. */}
              <p className="text-xl text-dark-300 mb-6">
                Meet real people. If nobody is free, a clearly labelled AI host keeps you
                company until someone is.
              </p>
              <div className="mb-8">
                <LivePulse variant="inline" />
              </div>
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Button
                  size="xl"
                  onClick={() => goStart('/lobby')}
                  rightIcon={<ArrowRight size={20} />}
                  className="bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 hover:from-gold-400 hover:via-gold-300 hover:to-gold-400 text-dark-950 font-bold shadow-glow-gold-lg hover:shadow-glow-gold-xl transition-all"
                >
                  Start Matching Now
                </Button>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Footer with gold accents */}
      <footer className="relative z-10 px-6 py-8 lg:px-12 border-t border-gold-500/10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <LogoIcon size="sm" variant="gold" />
            <span className="text-dark-400">&copy; 2025 Dirmegle. All rights reserved.</span>
          </div>
          <nav className="flex items-center gap-6 text-dark-400 text-sm" aria-label="Footer navigation">
            <a href="/privacy" onClick={(e) => { e.preventDefault(); navigate('/privacy') }} className="hover:text-gold-300 transition-colors">Privacy Policy</a>
            <a href="/terms" onClick={(e) => { e.preventDefault(); navigate('/terms') }} className="hover:text-gold-300 transition-colors">Terms of Service</a>
            <a href="/guidelines" onClick={(e) => { e.preventDefault(); navigate('/guidelines') }} className="hover:text-gold-300 transition-colors">Community Guidelines</a>
            <a href="/tutorial" onClick={(e) => { e.preventDefault(); navigate('/tutorial') }} className="hover:text-gold-300 transition-colors">How It Works</a>
            <button onClick={() => {
              window.scrollTo({ top: 0, behavior: 'smooth' })
              setShowContactModal(true)
            }} className="hover:text-gold-300 transition-colors">Contact</button>
          </nav>
        </div>
      </footer>

      {/* Contact Modal */}
      <ContactModal isOpen={showContactModal} onClose={() => setShowContactModal(false)} />
    </div>
  )
}

export default Landing
