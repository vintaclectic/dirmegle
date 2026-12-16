import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Play,
  Users,
  Gamepad2,
  Star,
  MessageCircle,
  Video,
  Mic,
  Shield,
  Trophy,
  Target,
  Sparkles,
  Zap,
  Heart,
  ThumbsUp,
  Timer,
  Crown,
  Dice1,
  HelpCircle,
  CheckCircle2,
  LogIn,
} from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { useAuthStore } from '@/stores/authStore'
import { useAuthModal } from '@/components/auth'
import { cn } from '@/lib/utils'
import { SEO, getBreadcrumbSchema, getHowToSchema, getFAQSchema } from '@/components/SEO'

interface TutorialStep {
  id: string
  title: string
  description: string
  icon: typeof Play
  color: string
  content: React.ReactNode
}

const tutorialSteps: TutorialStep[] = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    description: 'Learn the basics of Dirmegle',
    icon: Play,
    color: 'bg-primary-500',
    content: (
      <div className="space-y-6">
        <p className="text-dark-300">
          Welcome to Dirmegle, a modern social discovery platform where you can meet new people through video, audio, and text chat. Here's how to get started:
        </p>
        <div className="space-y-4">
          <div className="flex items-start gap-4 p-4 rounded-xl bg-dark-800/50">
            <div className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center flex-shrink-0">
              <span className="text-primary-400 font-bold">1</span>
            </div>
            <div>
              <h4 className="font-medium text-white mb-1">Create Your Account</h4>
              <p className="text-sm text-dark-400">Sign up with your email or connect via Google/GitHub. Choose a unique username that represents you.</p>
            </div>
          </div>
          <div className="flex items-start gap-4 p-4 rounded-xl bg-dark-800/50">
            <div className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center flex-shrink-0">
              <span className="text-primary-400 font-bold">2</span>
            </div>
            <div>
              <h4 className="font-medium text-white mb-1">Set Up Your Profile</h4>
              <p className="text-sm text-dark-400">Add a profile picture, write a short bio, and link your social media accounts to help others get to know you.</p>
            </div>
          </div>
          <div className="flex items-start gap-4 p-4 rounded-xl bg-dark-800/50">
            <div className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center flex-shrink-0">
              <span className="text-primary-400 font-bold">3</span>
            </div>
            <div>
              <h4 className="font-medium text-white mb-1">Choose Your Interests</h4>
              <p className="text-sm text-dark-400">Select up to 5 interests to help our matchmaking system find people with similar interests.</p>
            </div>
          </div>
          <div className="flex items-start gap-4 p-4 rounded-xl bg-dark-800/50">
            <div className="w-8 h-8 rounded-full bg-primary-500/20 flex items-center justify-center flex-shrink-0">
              <span className="text-primary-400 font-bold">4</span>
            </div>
            <div>
              <h4 className="font-medium text-white mb-1">Start Matching</h4>
              <p className="text-sm text-dark-400">Click "Start Matching" to join the queue. You'll be connected with someone within seconds!</p>
            </div>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'match-modes',
    title: 'Match Modes',
    description: 'Explore different ways to connect',
    icon: Users,
    color: 'bg-accent-500',
    content: (
      <div className="space-y-6">
        <p className="text-dark-300">
          Dirmegle offers multiple match modes to suit your social preferences:
        </p>
        <div className="grid gap-4">
          <div className="p-4 rounded-xl bg-gradient-to-r from-primary-500/10 to-primary-500/5 border border-primary-500/20">
            <div className="flex items-center gap-3 mb-2">
              <Users className="w-5 h-5 text-primary-400" />
              <h4 className="font-medium text-white">Solo Mode</h4>
            </div>
            <p className="text-sm text-dark-400">One-on-one conversations. Perfect for making meaningful connections with individuals.</p>
          </div>
          <div className="p-4 rounded-xl bg-gradient-to-r from-accent-500/10 to-accent-500/5 border border-accent-500/20">
            <div className="flex items-center gap-3 mb-2">
              <Users className="w-5 h-5 text-accent-400" />
              <h4 className="font-medium text-white">Duo Mode</h4>
            </div>
            <p className="text-sm text-dark-400">Bring a friend! Match with another duo for 2v2 conversations and games.</p>
          </div>
          <div className="p-4 rounded-xl bg-gradient-to-r from-purple-500/10 to-purple-500/5 border border-purple-500/20">
            <div className="flex items-center gap-3 mb-2">
              <Users className="w-5 h-5 text-purple-400" />
              <h4 className="font-medium text-white">Trio Mode</h4>
            </div>
            <p className="text-sm text-dark-400">Three's company! Get matched in groups of three for dynamic conversations.</p>
          </div>
          <div className="p-4 rounded-xl bg-gradient-to-r from-amber-500/10 to-amber-500/5 border border-amber-500/20">
            <div className="flex items-center gap-3 mb-2">
              <Crown className="w-5 h-5 text-amber-400" />
              <h4 className="font-medium text-white">Party Mode</h4>
            </div>
            <p className="text-sm text-dark-400">Create or join larger groups for party-style interactions with multiple participants.</p>
          </div>
          <div className="p-4 rounded-xl bg-gradient-to-r from-rose-500/10 to-rose-500/5 border border-rose-500/20">
            <div className="flex items-center gap-3 mb-2">
              <Target className="w-5 h-5 text-rose-400" />
              <h4 className="font-medium text-white">Arena Mode</h4>
            </div>
            <p className="text-sm text-dark-400">Competitive mode for games and challenges. Earn bonus XP and climb the leaderboards!</p>
          </div>
          <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 to-emerald-500/5 border border-emerald-500/20">
            <div className="flex items-center gap-3 mb-2">
              <MessageCircle className="w-5 h-5 text-emerald-400" />
              <h4 className="font-medium text-white">Topic Mode</h4>
            </div>
            <p className="text-sm text-dark-400">Match based on specific topics like gaming, music, tech, or current events.</p>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'games',
    title: 'Games & Activities',
    description: 'Fun games to play during matches',
    icon: Gamepad2,
    color: 'bg-rose-500',
    content: (
      <div className="space-y-6">
        <p className="text-dark-300">
          Break the ice and have fun with built-in games! Games can be started by either participant during a match.
        </p>
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-dark-800/50">
            <div className="flex items-center gap-3 mb-2">
              <Dice1 className="w-5 h-5 text-amber-400" />
              <h4 className="font-medium text-white">Truth or Dare</h4>
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400">Popular</span>
            </div>
            <p className="text-sm text-dark-400 mb-3">The classic party game! Take turns choosing truth or dare. Complete challenges for bonus XP.</p>
            <div className="text-xs text-dark-500">
              <span className="text-primary-400">+15 XP</span> per completed challenge
            </div>
          </div>
          <div className="p-4 rounded-xl bg-dark-800/50">
            <div className="flex items-center gap-3 mb-2">
              <HelpCircle className="w-5 h-5 text-blue-400" />
              <h4 className="font-medium text-white">20 Questions</h4>
            </div>
            <p className="text-sm text-dark-400 mb-3">One player thinks of something, the other has 20 yes/no questions to guess it.</p>
            <div className="text-xs text-dark-500">
              <span className="text-primary-400">+10 XP</span> for winning
            </div>
          </div>
          <div className="p-4 rounded-xl bg-dark-800/50">
            <div className="flex items-center gap-3 mb-2">
              <Sparkles className="w-5 h-5 text-purple-400" />
              <h4 className="font-medium text-white">Would You Rather</h4>
            </div>
            <p className="text-sm text-dark-400 mb-3">Choose between two scenarios. See if your match agrees with your choices!</p>
            <div className="text-xs text-dark-500">
              <span className="text-primary-400">+5 XP</span> per question answered
            </div>
          </div>
          <div className="p-4 rounded-xl bg-dark-800/50">
            <div className="flex items-center gap-3 mb-2">
              <Zap className="w-5 h-5 text-yellow-400" />
              <h4 className="font-medium text-white">Quick Draw</h4>
            </div>
            <p className="text-sm text-dark-400 mb-3">Take turns drawing while the other guesses. Test your artistic skills!</p>
            <div className="text-xs text-dark-500">
              <span className="text-primary-400">+20 XP</span> for correct guesses
            </div>
          </div>
          <div className="p-4 rounded-xl bg-dark-800/50">
            <div className="flex items-center gap-3 mb-2">
              <MessageCircle className="w-5 h-5 text-emerald-400" />
              <h4 className="font-medium text-white">Word Chain</h4>
            </div>
            <p className="text-sm text-dark-400 mb-3">Say a word starting with the last letter of the previous word. Don't repeat!</p>
            <div className="text-xs text-dark-500">
              <span className="text-primary-400">+2 XP</span> per word
            </div>
          </div>
        </div>
        <div className="p-4 rounded-xl bg-primary-500/10 border border-primary-500/20">
          <p className="text-sm text-primary-300">
            <strong>Pro tip:</strong> Games in Arena Mode award 2x XP! Challenge your match to earn more.
          </p>
        </div>
      </div>
    ),
  },
  {
    id: 'karma-system',
    title: 'Karma & Tiers',
    description: 'Understand the progression system',
    icon: Star,
    color: 'bg-amber-500',
    content: (
      <div className="space-y-6">
        <p className="text-dark-300">
          Dirmegle uses a Karma system to reward positive behavior and create a better community.
        </p>
        <div className="space-y-4">
          <h4 className="font-medium text-white">How to Earn Karma</h4>
          <div className="grid gap-3">
            {[
              { action: 'Receive a positive rating', karma: '+10', color: 'text-emerald-400' },
              { action: 'Complete a game', karma: '+5', color: 'text-emerald-400' },
              { action: 'Long conversation (10+ min)', karma: '+15', color: 'text-emerald-400' },
              { action: 'Daily login streak', karma: '+5/day', color: 'text-emerald-400' },
              { action: 'Receive negative rating', karma: '-5', color: 'text-rose-400' },
              { action: 'Get reported (verified)', karma: '-50', color: 'text-rose-400' },
            ].map((item, i) => (
              <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-dark-800/50">
                <span className="text-sm text-dark-300">{item.action}</span>
                <span className={cn('font-medium', item.color)}>{item.karma}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <h4 className="font-medium text-white">Tier Progression</h4>
          <div className="space-y-3">
            {[
              { tier: 'Bronze', karma: '0', color: 'from-amber-700 to-amber-600' },
              { tier: 'Silver', karma: '500', color: 'from-gray-400 to-gray-300' },
              { tier: 'Gold', karma: '2,000', color: 'from-yellow-500 to-yellow-400' },
              { tier: 'Platinum', karma: '5,000', color: 'from-cyan-400 to-cyan-300' },
              { tier: 'Diamond', karma: '10,000', color: 'from-blue-400 to-purple-400' },
              { tier: 'Master', karma: '20,000', color: 'from-purple-500 to-pink-500' },
              { tier: 'Legend', karma: '50,000', color: 'from-amber-400 via-rose-500 to-purple-600' },
            ].map((t, i) => (
              <div key={i} className="flex items-center gap-4 p-3 rounded-lg bg-dark-800/50">
                <div className={cn('w-8 h-8 rounded-lg bg-gradient-to-br', t.color)} />
                <span className="text-white font-medium flex-1">{t.tier}</span>
                <span className="text-sm text-dark-400">{t.karma} Karma</span>
              </div>
            ))}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <p className="text-sm text-amber-300">
            <strong>Benefits:</strong> Higher tiers unlock exclusive badges, priority matchmaking, and access to special events!
          </p>
        </div>
      </div>
    ),
  },
  {
    id: 'communication',
    title: 'Communication',
    description: 'Video, audio, and text chat',
    icon: Video,
    color: 'bg-emerald-500',
    content: (
      <div className="space-y-6">
        <p className="text-dark-300">
          Connect with others through multiple communication options during your matches.
        </p>
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-dark-800/50">
            <div className="flex items-center gap-3 mb-3">
              <Video className="w-5 h-5 text-emerald-400" />
              <h4 className="font-medium text-white">Video Chat</h4>
            </div>
            <p className="text-sm text-dark-400 mb-3">Face-to-face conversations for the most personal experience. You can turn your camera on/off at any time.</p>
            <ul className="text-sm text-dark-400 space-y-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Toggle camera on/off during match
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Switch between front/back camera
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Virtual backgrounds available
              </li>
            </ul>
          </div>
          <div className="p-4 rounded-xl bg-dark-800/50">
            <div className="flex items-center gap-3 mb-3">
              <Mic className="w-5 h-5 text-blue-400" />
              <h4 className="font-medium text-white">Audio Chat</h4>
            </div>
            <p className="text-sm text-dark-400 mb-3">Voice-only conversations. Great when you want to chat without video.</p>
            <ul className="text-sm text-dark-400 space-y-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Toggle microphone on/off
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Push-to-talk option available
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Background noise suppression
              </li>
            </ul>
          </div>
          <div className="p-4 rounded-xl bg-dark-800/50">
            <div className="flex items-center gap-3 mb-3">
              <MessageCircle className="w-5 h-5 text-purple-400" />
              <h4 className="font-medium text-white">Text Chat</h4>
            </div>
            <p className="text-sm text-dark-400 mb-3">Send text messages alongside video/audio. Supports emojis and GIFs!</p>
            <ul className="text-sm text-dark-400 space-y-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Real-time messaging
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Emoji reactions
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                GIF support
              </li>
            </ul>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: 'safety',
    title: 'Safety & Reporting',
    description: 'Stay safe while connecting',
    icon: Shield,
    color: 'bg-blue-500',
    content: (
      <div className="space-y-6">
        <p className="text-dark-300">
          Your safety is our top priority. Here's how we keep the community safe:
        </p>
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-dark-800/50">
            <h4 className="font-medium text-white mb-2">Reporting Users</h4>
            <p className="text-sm text-dark-400 mb-3">If someone is behaving inappropriately, you can report them:</p>
            <ol className="text-sm text-dark-400 space-y-2">
              <li>1. Click the report button during or after a match</li>
              <li>2. Select the reason for your report</li>
              <li>3. Optionally add additional details</li>
              <li>4. Submit - the report is saved and they're blocked</li>
            </ol>
          </div>
          <div className="p-4 rounded-xl bg-dark-800/50">
            <h4 className="font-medium text-white mb-2">Blocking Users</h4>
            <p className="text-sm text-dark-400">Block users you don't want to match with again. They won't be able to see your profile or match with you.</p>
          </div>
          <div className="p-4 rounded-xl bg-dark-800/50">
            <h4 className="font-medium text-white mb-2">Community Guidelines</h4>
            <p className="text-sm text-dark-400">All users must follow our community guidelines. Violations can result in:</p>
            <ul className="text-sm text-dark-400 mt-2 space-y-1">
              <li>• Warning and karma deduction</li>
              <li>• Temporary suspension</li>
              <li>• Permanent ban for severe violations</li>
            </ul>
          </div>
        </div>
        <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
          <p className="text-sm text-blue-300">
            <strong>Remember:</strong> Never share personal information like your address, phone number, or financial details with strangers.
          </p>
        </div>
      </div>
    ),
  },
  {
    id: 'tips',
    title: 'Pro Tips',
    description: 'Get the most out of Dirmegle',
    icon: Trophy,
    color: 'bg-purple-500',
    content: (
      <div className="space-y-6">
        <p className="text-dark-300">
          Expert tips to enhance your Dirmegle experience:
        </p>
        <div className="space-y-4">
          {[
            {
              icon: Heart,
              title: 'Be Genuine',
              tip: 'Authentic conversations lead to better connections. Be yourself!',
            },
            {
              icon: ThumbsUp,
              title: 'Give Positive Ratings',
              tip: 'Had a good conversation? Give a positive rating - it helps both of you!',
            },
            {
              icon: Timer,
              title: 'Longer is Better',
              tip: 'Conversations over 10 minutes earn bonus karma and XP.',
            },
            {
              icon: Gamepad2,
              title: 'Play Games',
              tip: 'Games are great icebreakers and earn you extra XP.',
            },
            {
              icon: Target,
              title: 'Use Interests',
              tip: 'Adding interests dramatically improves match quality.',
            },
            {
              icon: Sparkles,
              title: 'Try Different Modes',
              tip: 'Each mode offers a unique experience. Explore them all!',
            },
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-4 p-4 rounded-xl bg-dark-800/50">
              <div className="w-10 h-10 rounded-lg bg-purple-500/20 flex items-center justify-center flex-shrink-0">
                <item.icon className="w-5 h-5 text-purple-400" />
              </div>
              <div>
                <h4 className="font-medium text-white mb-1">{item.title}</h4>
                <p className="text-sm text-dark-400">{item.tip}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  },
]

export function Tutorial() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()
  const { openLogin } = useAuthModal()
  const [activeStep, setActiveStep] = useState(0)

  const currentStep = tutorialSteps[activeStep]

  return (
    <div className="min-h-screen bg-dark-950">
      <SEO
        title="How to Use Dirmegle - Tutorial & Guide"
        description="Learn how to use Dirmegle for random video chat. Complete guide to match modes (Solo, Duo, Trio, Party, Arena), mini games (Truth or Dare, 20 Questions), karma system, and tips for meeting new people online."
        canonicalUrl="/tutorial"
        keywords="how to use dirmegle, dirmegle tutorial, random video chat guide, omegle alternative guide, video chat tips, how to video chat with strangers, dirmegle match modes, dirmegle games, dirmegle karma system"
        jsonLd={[
          getBreadcrumbSchema([
            { name: 'Home', url: '/' },
            { name: 'Tutorial', url: '/tutorial' },
          ]),
          getHowToSchema(),
          getFAQSchema([
            { question: 'How do I start video chatting on Dirmegle?', answer: 'Create a free account, set up your profile with interests, choose a match mode, and click Start Matching. You will be connected with a stranger within seconds.' },
            { question: 'What match modes does Dirmegle have?', answer: 'Dirmegle offers Solo (1-on-1), Duo (2v2), Trio (3-person), Party (group), Arena (competitive), and Topic-based matching modes.' },
            { question: 'What games can I play on Dirmegle?', answer: 'You can play Truth or Dare, 20 Questions, Would You Rather, Quick Draw, and Word Chain during video chats to break the ice and earn XP.' },
            { question: 'How does the Dirmegle karma system work?', answer: 'Earn karma through positive interactions, completing games, and long conversations. Higher karma unlocks exclusive badges, priority matchmaking, and special events.' },
          ]),
        ]}
      />

      {/* Background */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary-500/5 rounded-full blur-[150px]" />
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-accent-500/5 rounded-full blur-[120px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-dark-800">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-dark-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={20} />
            <span>Back</span>
          </motion.button>

          <h1 className="text-lg font-semibold text-white">Tutorial</h1>

          <div className="flex items-center gap-3">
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
            <Button
              size="sm"
              onClick={() => navigate('/lobby')}
            >
              Start Matching
            </Button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="relative z-10 max-w-6xl mx-auto px-6 py-8">
        <div className="grid lg:grid-cols-[300px_1fr] gap-8">
          {/* Sidebar */}
          <div className="space-y-2">
            <h2 className="text-sm font-medium text-dark-400 mb-4 px-3">TOPICS</h2>
            {tutorialSteps.map((step, index) => (
              <motion.button
                key={step.id}
                whileHover={{ x: 4 }}
                onClick={() => setActiveStep(index)}
                className={cn(
                  'w-full flex items-center gap-3 p-3 rounded-xl transition-all',
                  activeStep === index
                    ? 'bg-dark-800 text-white'
                    : 'text-dark-400 hover:text-white hover:bg-dark-800/50'
                )}
              >
                <div
                  className={cn(
                    'w-10 h-10 rounded-lg flex items-center justify-center',
                    activeStep === index ? step.color : 'bg-dark-700'
                  )}
                >
                  <step.icon size={20} className={activeStep === index ? 'text-white' : 'text-dark-400'} />
                </div>
                <div className="text-left">
                  <div className="font-medium">{step.title}</div>
                  <div className="text-xs text-dark-500">{step.description}</div>
                </div>
              </motion.button>
            ))}
          </div>

          {/* Content */}
          <Card variant="glass" padding="lg">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.3 }}
              >
                <div className="flex items-center gap-4 mb-6">
                  <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', currentStep.color)}>
                    <currentStep.icon size={24} className="text-white" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-white">{currentStep.title}</h2>
                    <p className="text-dark-400">{currentStep.description}</p>
                  </div>
                </div>

                {currentStep.content}

                {/* Navigation */}
                <div className="flex items-center justify-between mt-8 pt-6 border-t border-dark-700">
                  <Button
                    variant="ghost"
                    leftIcon={<ArrowLeft size={18} />}
                    onClick={() => setActiveStep(Math.max(0, activeStep - 1))}
                    disabled={activeStep === 0}
                  >
                    Previous
                  </Button>
                  <div className="flex items-center gap-2">
                    {tutorialSteps.map((_, i) => (
                      <button
                        key={i}
                        onClick={() => setActiveStep(i)}
                        className={cn(
                          'w-2 h-2 rounded-full transition-all',
                          i === activeStep ? 'bg-primary-500 w-6' : 'bg-dark-600 hover:bg-dark-500'
                        )}
                      />
                    ))}
                  </div>
                  <Button
                    rightIcon={<ArrowRight size={18} />}
                    onClick={() => setActiveStep(Math.min(tutorialSteps.length - 1, activeStep + 1))}
                    disabled={activeStep === tutorialSteps.length - 1}
                  >
                    Next
                  </Button>
                </div>
              </motion.div>
            </AnimatePresence>
          </Card>
        </div>
      </main>
    </div>
  )
}

export default Tutorial
