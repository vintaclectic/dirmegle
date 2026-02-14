import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, LogIn } from 'lucide-react'
import { Logo } from '@/components/ui/Logo'
import { useAuthStore } from '@/stores/authStore'
import { useAuthModal } from '@/components/auth'
import { SEO, getBreadcrumbSchema } from '@/components/SEO'

export function Terms() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()
  const { openLogin } = useAuthModal()
  const lastUpdated = 'January 4, 2025'

  return (
    <div className="min-h-screen bg-dark-950">
      <SEO
        title="Terms of Service"
        description="Dirmegle Terms of Service. Read about user conduct, content moderation, privacy, and legal terms for using Dirmegle random video chat platform."
        canonicalUrl="/terms"
        keywords="dirmegle terms of service, dirmegle terms, video chat terms, random chat rules, dirmegle legal"
        jsonLd={getBreadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Terms of Service', url: '/terms' },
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
          <h1 className="text-4xl font-bold text-white mb-2">Terms of Service</h1>
          <p className="text-dark-400 mb-8">Last updated: {lastUpdated}</p>

          <div className="prose prose-invert prose-purple max-w-none">
            <div className="space-y-8 text-dark-200">
              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">1. Acceptance of Terms</h2>
                <p>
                  By accessing or using Dirmegle ("the Service"), you agree to be bound by these Terms of Service.
                  If you do not agree to these terms, please do not use the Service. These terms apply to all
                  visitors, users, and others who access or use the Service.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">2. Age Requirements</h2>
                <p>
                  <strong className="text-white">You must be at least 18 years old to use Dirmegle.</strong> By using
                  this service, you represent and warrant that you are at least 18 years of age. If you are under 18,
                  you are not permitted to use this service under any circumstances.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">3. Description of Service</h2>
                <p>
                  Dirmegle is a social discovery platform that enables users to connect with strangers through video
                  chat, text messaging, and interactive games. The Service facilitates random matching between users
                  based on selected preferences and interests.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">4. User Conduct</h2>
                <p className="mb-4">You agree NOT to use the Service to:</p>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Engage in any illegal activity or violate any applicable laws</li>
                  <li>Transmit any content that is unlawful, harmful, threatening, abusive, harassing, defamatory, vulgar, obscene, or otherwise objectionable</li>
                  <li>Transmit sexually explicit content, nudity, or pornographic material</li>
                  <li>Harass, bully, stalk, or intimidate other users</li>
                  <li>Impersonate any person or entity</li>
                  <li>Transmit any viruses, worms, or other malicious code</li>
                  <li>Collect or harvest personal information about other users</li>
                  <li>Use the Service for any commercial purposes without our prior written consent</li>
                  <li>Attempt to bypass any security measures or access restricted areas</li>
                  <li>Engage in any activity that could harm minors</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">5. Content and Moderation</h2>
                <p>
                  While we employ moderation systems, <strong className="text-white">Dirmegle cannot guarantee
                  that all content will be appropriate or safe.</strong> Users may encounter content that is
                  offensive, inappropriate, or objectionable. You use this service at your own risk.
                </p>
                <p className="mt-4">
                  We reserve the right to monitor, review, and remove any content that violates these terms.
                  We may also terminate or suspend access to users who violate these terms without prior notice.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">6. Privacy</h2>
                <p>
                  Your use of the Service is also governed by our <a href="/privacy" className="text-primary-400 hover:underline">Privacy Policy</a>.
                  By using Dirmegle, you consent to the collection and use of your information as described in the Privacy Policy.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">7. Disclaimer of Warranties</h2>
                <p>
                  THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EITHER EXPRESS
                  OR IMPLIED. WE DO NOT WARRANT THAT THE SERVICE WILL BE UNINTERRUPTED, SECURE, OR ERROR-FREE.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">8. Limitation of Liability</h2>
                <p>
                  TO THE MAXIMUM EXTENT PERMITTED BY LAW, DIRMEGLE SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL,
                  SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS OR REVENUES, WHETHER INCURRED
                  DIRECTLY OR INDIRECTLY, OR ANY LOSS OF DATA, USE, GOODWILL, OR OTHER INTANGIBLE LOSSES.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">9. Indemnification</h2>
                <p>
                  You agree to indemnify and hold harmless Dirmegle and its officers, directors, employees, and agents
                  from any claims, damages, losses, liabilities, costs, and expenses arising from your use of the Service
                  or violation of these Terms.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">10. Termination</h2>
                <p>
                  We may terminate or suspend your access to the Service immediately, without prior notice or liability,
                  for any reason, including breach of these Terms. Upon termination, your right to use the Service will
                  immediately cease.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">11. Changes to Terms</h2>
                <p>
                  We reserve the right to modify these Terms at any time. We will notify users of significant changes
                  by posting the new Terms on this page with an updated "Last Updated" date. Your continued use of the
                  Service after any changes constitutes acceptance of the new Terms.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">12. Contact Us</h2>
                <p>
                  If you have any questions about these Terms, please contact us at{' '}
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

export default Terms
