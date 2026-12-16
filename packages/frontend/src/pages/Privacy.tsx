import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, LogIn } from 'lucide-react'
import { Logo } from '@/components/ui/Logo'
import { useAuthStore } from '@/stores/authStore'
import { useAuthModal } from '@/components/auth'
import { SEO, getBreadcrumbSchema } from '@/components/SEO'

export function Privacy() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()
  const { openLogin } = useAuthModal()
  const lastUpdated = 'January 4, 2025'

  return (
    <div className="min-h-screen bg-dark-950">
      <SEO
        title="Privacy Policy"
        description="Dirmegle Privacy Policy. Learn how we collect, use, and protect your data. Peer-to-peer video streams, GDPR compliance, data rights, and cookie policy for our random video chat platform."
        canonicalUrl="/privacy"
        keywords="dirmegle privacy policy, dirmegle privacy, video chat privacy, random chat data protection, dirmegle data collection"
        jsonLd={getBreadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Privacy Policy', url: '/privacy' },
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
          <h1 className="text-4xl font-bold text-white mb-2">Privacy Policy</h1>
          <p className="text-dark-400 mb-8">Last updated: {lastUpdated}</p>

          <div className="prose prose-invert prose-purple max-w-none">
            <div className="space-y-8 text-dark-200">
              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">1. Introduction</h2>
                <p>
                  At Dirmegle, we respect your privacy and are committed to protecting your personal data.
                  This Privacy Policy explains how we collect, use, disclose, and safeguard your information
                  when you use our Service.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">2. Information We Collect</h2>
                <h3 className="text-xl font-medium text-white mt-4 mb-2">2.1 Information You Provide</h3>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Account information (username, email, password)</li>
                  <li>Profile information (avatar, interests, preferences)</li>
                  <li>Communications you send through the Service</li>
                </ul>

                <h3 className="text-xl font-medium text-white mt-4 mb-2">2.2 Automatically Collected Information</h3>
                <ul className="list-disc pl-6 space-y-2">
                  <li>IP address and general location data</li>
                  <li>Device information (browser type, operating system)</li>
                  <li>Usage data (pages visited, features used, session duration)</li>
                  <li>Cookies and similar tracking technologies</li>
                </ul>

                <h3 className="text-xl font-medium text-white mt-4 mb-2">2.3 Video and Audio Data</h3>
                <p>
                  Video and audio streams are transmitted peer-to-peer between users and are NOT recorded
                  or stored by Dirmegle. However, other users may record these streams without your knowledge.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">3. How We Use Your Information</h2>
                <ul className="list-disc pl-6 space-y-2">
                  <li>To provide, maintain, and improve the Service</li>
                  <li>To match you with other users based on preferences</li>
                  <li>To process your account registration and manage your account</li>
                  <li>To enforce our Terms of Service and Community Guidelines</li>
                  <li>To detect, prevent, and address technical issues and fraud</li>
                  <li>To send you updates, notifications, and support messages</li>
                  <li>To comply with legal obligations</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">4. Information Sharing</h2>
                <p className="mb-4">We may share your information in the following circumstances:</p>
                <ul className="list-disc pl-6 space-y-2">
                  <li><strong className="text-white">With Other Users:</strong> Your username and profile information are visible to users you match with</li>
                  <li><strong className="text-white">Service Providers:</strong> Third-party companies that help us operate the Service</li>
                  <li><strong className="text-white">AI hosts:</strong> What you type to an AI host (named “AI_…”) is sent to an AI provider to write its reply. Chats with people are not.</li>
                  <li><strong className="text-white">Legal Requirements:</strong> When required by law or to protect our rights</li>
                  <li><strong className="text-white">Business Transfers:</strong> In connection with a merger, acquisition, or sale of assets</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">5. Data Security</h2>
                <p>
                  We implement appropriate technical and organizational measures to protect your personal data
                  against unauthorized access, alteration, disclosure, or destruction. However, no method of
                  transmission over the Internet is 100% secure, and we cannot guarantee absolute security.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">6. Data Retention</h2>
                <p>
                  We retain your personal data only for as long as necessary to fulfill the purposes for which
                  it was collected, including to satisfy legal, accounting, or reporting requirements.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">7. Your Rights</h2>
                <p className="mb-4">Depending on your location, you may have the following rights:</p>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Access your personal data</li>
                  <li>Correct inaccurate data</li>
                  <li>Request deletion of your data</li>
                  <li>Object to processing of your data</li>
                  <li>Data portability</li>
                  <li>Withdraw consent at any time</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">8. Cookies</h2>
                <p>
                  We use cookies and similar tracking technologies to collect and store information about
                  your preferences and activity on our Service. You can control cookies through your browser
                  settings, but disabling cookies may affect the functionality of the Service.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">9. Children's Privacy</h2>
                <p>
                  Dirmegle is not intended for users under 18 years of age. We do not knowingly collect
                  personal data from children. If we become aware that we have collected personal data
                  from a child under 18, we will take steps to delete that information.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">10. International Data Transfers</h2>
                <p>
                  Your information may be transferred to and processed in countries other than your country
                  of residence. These countries may have different data protection laws. By using the Service,
                  you consent to such transfers.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">11. Changes to This Policy</h2>
                <p>
                  We may update this Privacy Policy from time to time. We will notify you of significant
                  changes by posting the new policy on this page with an updated "Last Updated" date.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-white mb-4">12. Contact Us</h2>
                <p>
                  If you have questions about this Privacy Policy or our privacy practices, please contact us at{' '}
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

export default Privacy
