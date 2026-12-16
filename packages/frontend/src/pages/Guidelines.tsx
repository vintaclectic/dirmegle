import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, Shield, Heart, AlertTriangle, Ban, MessageCircle, Users, LogIn } from 'lucide-react'
import { Logo } from '@/components/ui/Logo'
import { useAuthStore } from '@/stores/authStore'
import { useAuthModal } from '@/components/auth'
import { SEO, getBreadcrumbSchema } from '@/components/SEO'

export function Guidelines() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()
  const { openLogin } = useAuthModal()
  const lastUpdated = 'January 4, 2025'

  const rules = [
    {
      icon: Shield,
      title: 'Be Respectful',
      description: 'Treat everyone with dignity and respect. Harassment, bullying, hate speech, and discrimination will not be tolerated.',
      color: 'primary'
    },
    {
      icon: Users,
      title: 'Adults Only',
      description: 'Dirmegle is for users 18 and older only. Any interaction with or involving minors is strictly prohibited.',
      color: 'amber'
    },
    {
      icon: Ban,
      title: 'No Illegal Content',
      description: 'Do not share, request, or discuss any illegal content or activities. This includes drugs, weapons, and exploitation.',
      color: 'rose'
    },
    {
      icon: AlertTriangle,
      title: 'No Explicit Content',
      description: 'Nudity, sexual content, and sexually explicit behavior are prohibited. Keep it appropriate.',
      color: 'orange'
    },
    {
      icon: Heart,
      title: 'Be Kind',
      description: 'Spread positivity. Give constructive feedback, be encouraging, and help make Dirmegle a welcoming place.',
      color: 'emerald'
    },
    {
      icon: MessageCircle,
      title: 'Honest Communication',
      description: 'Be authentic. Do not impersonate others, spread misinformation, or engage in deceptive behavior.',
      color: 'blue'
    }
  ]

  return (
    <div className="min-h-screen bg-dark-950">
      <SEO
        title="Community Guidelines"
        description="Dirmegle Community Guidelines. Rules for safe and respectful random video chatting. Learn about prohibited behavior, karma and reputation, reporting violations, and enforcement policies."
        canonicalUrl="/guidelines"
        keywords="dirmegle community guidelines, dirmegle rules, video chat safety rules, random chat community standards, dirmegle moderation, safe video chat"
        jsonLd={getBreadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Community Guidelines', url: '/guidelines' },
        ])}
      />

      {/* Header */}
      <header className="border-b border-dark-800 sticky top-0 bg-dark-950/80 backdrop-blur-xl z-10">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-dark-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={20} />
            <span>Back</span>
          </motion.button>
          <div className="flex items-center gap-4">
            {!isAuthenticated && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={openLogin}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-gold-300 hover:text-gold-200 hover:bg-gold-500/10 transition-colors"
              >
                <LogIn size={15} />
                <span>Sign In</span>
              </motion.button>
            )}
            <Logo size="sm" />
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-4xl mx-auto px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1 className="text-4xl font-bold text-white mb-2">Community Guidelines</h1>
          <p className="text-dark-400 mb-8">Last updated: {lastUpdated}</p>

          {/* Introduction */}
          <div className="p-6 rounded-2xl bg-gradient-to-br from-primary-500/10 to-accent-500/10 border border-primary-500/20 mb-12">
            <p className="text-dark-200 text-lg">
              Dirmegle is a community built on connection and respect. These guidelines help ensure
              everyone has a positive, safe experience. Violations may result in warnings, temporary
              suspensions, or permanent bans.
            </p>
          </div>

          {/* Rules Grid */}
          <div className="grid md:grid-cols-2 gap-6 mb-12">
            {rules.map((rule, index) => (
              <motion.div
                key={rule.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className="p-6 rounded-2xl bg-dark-800/50 border border-dark-700"
              >
                <div className={`w-12 h-12 rounded-xl bg-${rule.color}-500/20 flex items-center justify-center mb-4`}>
                  <rule.icon className={`w-6 h-6 text-${rule.color}-400`} />
                </div>
                <h3 className="text-xl font-semibold text-white mb-2">{rule.title}</h3>
                <p className="text-dark-300">{rule.description}</p>
              </motion.div>
            ))}
          </div>

          {/* Detailed Guidelines */}
          <div className="prose prose-invert prose-purple max-w-none">
            <div className="space-y-8 text-dark-200">
              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">Prohibited Behavior</h2>
                <p className="mb-4">The following behaviors are strictly prohibited and will result in immediate action:</p>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Nudity, sexual content, or sexually explicit behavior</li>
                  <li>Harassment, bullying, threats, or intimidation</li>
                  <li>Hate speech, discrimination, or slurs based on race, gender, sexuality, religion, or other protected characteristics</li>
                  <li>Sharing or requesting content involving minors</li>
                  <li>Doxxing or sharing others' personal information</li>
                  <li>Spamming, scamming, or phishing attempts</li>
                  <li>Promoting violence, self-harm, or dangerous activities</li>
                  <li>Impersonating others or creating fake profiles</li>
                  <li>Using bots or automated tools (our own AI hosts are always named “AI_…”)</li>
                  <li>Recording or streaming without consent</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">Karma & Reputation</h2>
                <p>
                  Your behavior directly affects your Karma score and tier. Positive interactions earn Karma,
                  while negative behavior results in penalties. Users with low Karma may face restrictions
                  or be matched with other low-Karma users.
                </p>
                <ul className="list-disc pl-6 space-y-2 mt-4">
                  <li><strong className="text-emerald-400">Positive Karma:</strong> Helpful conversations, good ratings, completing matches</li>
                  <li><strong className="text-rose-400">Negative Karma:</strong> Reports, early disconnects, harassment, rule violations</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">Reporting Violations</h2>
                <p>
                  If you encounter behavior that violates these guidelines, please report it immediately
                  using the report button during or after a match. Reports help us maintain a safe community
                  and are reviewed by a person. A report of someone underage or of threats pauses that account immediately.
                </p>
                <p className="mt-4">
                  False reports or abuse of the reporting system will result in penalties to your own account.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">Enforcement</h2>
                <p className="mb-4">Violations may result in the following actions:</p>
                <ul className="list-disc pl-6 space-y-2">
                  <li><strong className="text-yellow-400">Warning:</strong> First-time minor violations</li>
                  <li><strong className="text-orange-400">Temporary Suspension:</strong> Repeated violations or moderate offenses</li>
                  <li><strong className="text-rose-400">Permanent Ban:</strong> Severe violations or continued misconduct</li>
                  <li><strong className="text-red-500">Legal Action:</strong> Criminal behavior may be reported to authorities</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">Stay Safe</h2>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Never share personal information (real name, address, phone number, etc.)</li>
                  <li>Be cautious of users asking for money or personal details</li>
                  <li>Report suspicious behavior immediately</li>
                  <li>Trust your instincts - if something feels wrong, disconnect</li>
                  <li>Remember: anything you share online can be recorded</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">Contact</h2>
                <p>
                  Questions about these guidelines? Contact us at{' '}
                  <a href="mailto:dirhaven@gmail.com" className="text-primary-400 hover:underline">dirhaven@gmail.com</a>
                </p>
              </section>
            </div>
          </div>
        </motion.div>
      </main>
    </div>
  )
}

export default Guidelines
