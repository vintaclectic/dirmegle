import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Users,
  Shield,
  Zap,
  Star,
  ArrowRight,
  Video,
  MessageCircle,
  Gamepad2,
  Globe,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Logo, LogoIcon } from '@/components/ui/Logo'

export function Landing() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-dark-950 overflow-hidden">
      {/* Animated background */}
      <div className="fixed inset-0 pointer-events-none">
        {/* Gradient orbs */}
        <motion.div
          className="absolute top-0 -left-40 w-96 h-96 bg-primary-500/30 rounded-full blur-[100px]"
          animate={{
            x: [0, 100, 0],
            y: [0, 50, 0],
          }}
          transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
        />
        <motion.div
          className="absolute bottom-0 right-0 w-96 h-96 bg-accent-500/20 rounded-full blur-[100px]"
          animate={{
            x: [0, -100, 0],
            y: [0, -50, 0],
          }}
          transition={{ duration: 15, repeat: Infinity, ease: 'linear' }}
        />
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-purple-500/10 rounded-full blur-[150px]"
          animate={{ scale: [1, 1.2, 1] }}
          transition={{ duration: 10, repeat: Infinity }}
        />

        {/* Grid pattern */}
        <div
          className="absolute inset-0 opacity-5"
          style={{
            backgroundImage: `linear-gradient(rgba(139, 92, 246, 0.3) 1px, transparent 1px),
                             linear-gradient(90deg, rgba(139, 92, 246, 0.3) 1px, transparent 1px)`,
            backgroundSize: '50px 50px',
          }}
        />
      </div>

      {/* Navigation */}
      <nav className="relative z-10 flex items-center justify-between px-6 py-4 lg:px-12">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <Logo size="md" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-4"
        >
          <Button variant="ghost" onClick={() => navigate('/auth')}>
            Sign In
          </Button>
          <Button onClick={() => navigate('/auth?register=true')}>
            Get Started
          </Button>
        </motion.div>
      </nav>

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
              {/* Badge */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-500/10 border border-primary-500/20 mb-6"
              >
                <Zap className="w-4 h-4 text-primary-400" />
                <span className="text-sm text-primary-300">Next-Gen Social Discovery</span>
              </motion.div>

              {/* Headline */}
              <h1 className="text-5xl lg:text-7xl font-bold text-white mb-6 leading-tight">
                Meet Your
                <br />
                <span className="gradient-text-animated">Perfect Vibe</span>
              </h1>

              {/* Subheadline */}
              <p className="text-xl text-dark-300 mb-8 max-w-lg">
                Connect with strangers who share your interests, mood, and energy.
                Video chat, play games, and build real connections.
              </p>

              {/* CTA buttons */}
              <div className="flex flex-wrap gap-4">
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Button
                    size="xl"
                    onClick={() => navigate('/lobby')}
                    rightIcon={<ArrowRight size={20} />}
                    className="group"
                  >
                    Start Matching
                    <motion.span
                      className="absolute inset-0 rounded-2xl bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity"
                      layoutId="button-hover"
                    />
                  </Button>
                </motion.div>
                <Button
                  size="xl"
                  variant="outline"
                  onClick={() => navigate('/auth')}
                >
                  Learn More
                </Button>
              </div>

              {/* Stats */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="flex gap-8 mt-12 pt-8 border-t border-dark-700"
              >
                {[
                  { value: '50K+', label: 'Active Users' },
                  { value: '2M+', label: 'Matches Made' },
                  { value: '4.9', label: 'App Rating', icon: Star },
                ].map((stat, i) => (
                  <div key={i}>
                    <div className="flex items-center gap-1">
                      <span className="text-2xl font-bold text-white">{stat.value}</span>
                      {stat.icon && <stat.icon className="w-5 h-5 text-yellow-400" />}
                    </div>
                    <span className="text-sm text-dark-400">{stat.label}</span>
                  </div>
                ))}
              </motion.div>
            </motion.div>

            {/* Right content - Hero visual */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="relative"
            >
              {/* Main card */}
              <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-dark-800 to-dark-900 border border-dark-700 p-1">
                <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-dark-800">
                  {/* Mock video grid */}
                  <div className="grid grid-cols-2 gap-2 p-4 h-full">
                    {[1, 2, 3, 4].map((i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.3 + i * 0.1 }}
                        className="rounded-xl bg-gradient-to-br from-dark-700 to-dark-800 overflow-hidden relative"
                      >
                        {/* Placeholder avatar */}
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary-500/50 to-accent-500/50" />
                        </div>
                        {/* Status indicator */}
                        <div className="absolute bottom-2 left-2 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/50 backdrop-blur-sm">
                          <div className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span className="text-xs text-white">User {i}</span>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  {/* Overlay controls */}
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-xl bg-dark-900/80 backdrop-blur-xl border border-dark-600">
                    <div className="w-10 h-10 rounded-full bg-dark-700 flex items-center justify-center">
                      <Video className="w-5 h-5 text-white" />
                    </div>
                    <div className="w-10 h-10 rounded-full bg-rose-600 flex items-center justify-center">
                      <ArrowRight className="w-5 h-5 text-white" />
                    </div>
                    <div className="w-10 h-10 rounded-full bg-dark-700 flex items-center justify-center">
                      <MessageCircle className="w-5 h-5 text-white" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating elements */}
              <motion.div
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 3, repeat: Infinity }}
                className="absolute -top-6 -right-6 px-4 py-3 rounded-xl bg-accent-500/20 border border-accent-500/30 backdrop-blur-xl"
              >
                <div className="flex items-center gap-2">
                  <Gamepad2 className="w-5 h-5 text-accent-400" />
                  <span className="text-sm font-medium text-accent-300">Play Games</span>
                </div>
              </motion.div>

              <motion.div
                animate={{ y: [0, 10, 0] }}
                transition={{ duration: 4, repeat: Infinity }}
                className="absolute -bottom-4 -left-4 px-4 py-3 rounded-xl bg-primary-500/20 border border-primary-500/30 backdrop-blur-xl"
              >
                <div className="flex items-center gap-2">
                  <Globe className="w-5 h-5 text-primary-400" />
                  <span className="text-sm font-medium text-primary-300">Global Matching</span>
                </div>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Features section */}
      <section className="relative z-10 px-6 py-24 lg:px-12 bg-dark-900/50">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl lg:text-5xl font-bold text-white mb-4">
              Why Dirmegle?
            </h2>
            <p className="text-xl text-dark-400 max-w-2xl mx-auto">
              We've reimagined random video chat for the modern age
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: Users,
                title: 'Smart Matching',
                description: 'Our AI matches you with people who share your interests and vibe',
                color: 'primary',
              },
              {
                icon: Shield,
                title: 'Safe & Secure',
                description: 'Advanced moderation and karma system keeps the community positive',
                color: 'emerald',
              },
              {
                icon: Gamepad2,
                title: 'Mini Games',
                description: 'Break the ice with built-in games like trivia and truth or dare',
                color: 'accent',
              },
              {
                icon: Zap,
                title: 'Instant Connect',
                description: 'No signups required to start - just click and meet someone new',
                color: 'amber',
              },
            ].map((feature, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                whileHover={{ y: -4 }}
                className="p-6 rounded-2xl bg-dark-800/50 border border-dark-700 hover:border-dark-600 transition-all"
              >
                <div
                  className={`w-12 h-12 rounded-xl mb-4 flex items-center justify-center bg-${feature.color}-500/20`}
                >
                  <feature.icon className={`w-6 h-6 text-${feature.color}-400`} />
                </div>
                <h3 className="text-lg font-semibold text-white mb-2">{feature.title}</h3>
                <p className="text-dark-400 text-sm">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA section */}
      <section className="relative z-10 px-6 py-24 lg:px-12">
        <div className="max-w-4xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="p-12 rounded-3xl bg-gradient-to-br from-primary-500/20 to-accent-500/20 border border-primary-500/30"
          >
            <h2 className="text-4xl lg:text-5xl font-bold text-white mb-4">
              Ready to Meet Your Match?
            </h2>
            <p className="text-xl text-dark-300 mb-8">
              Join thousands of people making real connections every day
            </p>
            <Button
              size="xl"
              onClick={() => navigate('/lobby')}
              rightIcon={<ArrowRight size={20} />}
            >
              Start Matching Now
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 px-6 py-8 lg:px-12 border-t border-dark-800">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <LogoIcon size="sm" />
            <span className="text-dark-400">2025 Dirmegle. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-6 text-dark-400 text-sm">
            <a href="#" className="hover:text-white transition-colors">Privacy</a>
            <a href="#" className="hover:text-white transition-colors">Terms</a>
            <a href="#" className="hover:text-white transition-colors">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default Landing
