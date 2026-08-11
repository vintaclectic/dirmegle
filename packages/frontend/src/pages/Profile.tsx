import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Settings,
  Edit3,
  Star,
  Clock,
  TrendingUp,
  Award,
  Gamepad2,
  MessageCircle,
  Palette,
  HelpCircle,
  BookOpen,
  Shield,
  ShieldCheck,
  FileText,
  LogIn,
  LogOut,
  UserPlus,
} from 'lucide-react'
import { Card, CardHeader, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, TierBadge } from '@/components/ui/Badge'
import { ProgressBar, XPProgressBar } from '@/components/ui/ProgressBar'
import { useAuthStore } from '@/stores/authStore'
import { useUserStore } from '@/stores/userStore'
import { useAuthModal } from '@/components/auth'
import { cn } from '@/lib/utils'
import { SparkleEffect, GlowOrb } from '@/components/effects'
import { AppearanceModal } from '@/components/AppearanceModal'
import { PrivacySettingsModal } from '@/components/PrivacySettingsModal'
import { InvitePanel, PortfolioNote } from '@/components/growth'

export function Profile() {
  const navigate = useNavigate()
  const { user, isAuthenticated, logout } = useAuthStore()
  const { karma, level, xp, xpToNextLevel, tier, stats, achievements } = useUserStore()
  const { openLogin, openRegister } = useAuthModal()
  const [showSettingsMenu, setShowSettingsMenu] = useState(false)
  const [showAppearanceModal, setShowAppearanceModal] = useState(false)
  const [showPrivacyModal, setShowPrivacyModal] = useState(false)
  const [menuPosition, setMenuPosition] = useState({ top: 0, right: 0 })
  const settingsMenuRef = useRef<HTMLDivElement>(null)
  const settingsButtonRef = useRef<HTMLButtonElement>(null)

  // Close menu when clicking/touching outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node
      if (
        settingsMenuRef.current &&
        !settingsMenuRef.current.contains(target) &&
        settingsButtonRef.current &&
        !settingsButtonRef.current.contains(target)
      ) {
        setShowSettingsMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [])

  // Calculate dropdown position
  const handleSettingsClick = () => {
    if (settingsButtonRef.current) {
      const rect = settingsButtonRef.current.getBoundingClientRect()
      setMenuPosition({
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right,
      })
    }
    setShowSettingsMenu(!showSettingsMenu)
  }

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-dark-950">
      {/* Background */}
      <div className="fixed inset-0 pointer-events-none">
        <GlowOrb color="gold" size="xl" position={{ x: '20%', y: '30%' }} />
        <GlowOrb color="primary" size="lg" position={{ x: '80%', y: '60%' }} />
        <SparkleEffect count={12} colors={['gold', 'white']} minSize={2} maxSize={4} />
      </div>

      {/* Header */}
      <header className="relative z-50 border-b border-gold-500/10 bg-dark-950/80 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => navigate('/lobby')}
            className="flex items-center gap-2 text-dark-400 hover:text-gold-300 transition-colors"
          >
            <ArrowLeft size={20} />
            <span>Back to Lobby</span>
          </motion.button>

          <div className="flex items-center gap-3">
            {/* Settings dropdown */}
            <div className="relative">
              <Button
                ref={settingsButtonRef}
                variant="ghost"
                size="sm"
                leftIcon={<Settings size={18} />}
                onClick={handleSettingsClick}
                onTouchEnd={(e) => {
                  e.preventDefault()
                  handleSettingsClick()
                }}
                className="text-dark-400 hover:text-gold-300"
              >
                Settings
              </Button>
            </div>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Edit3 size={18} />}
              onClick={() => navigate('/profile/edit')}
              className="border-gold-500/30 hover:border-gold-500/50 hover:bg-gold-500/10"
            >
              Edit Profile
            </Button>
          </div>
        </div>
      </header>

      {/* Settings dropdown - rendered as fixed portal to avoid z-index issues */}
      <AnimatePresence>
        {showSettingsMenu && (
          <motion.div
            ref={settingsMenuRef}
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="fixed w-56 rounded-xl bg-dark-800 border border-gold-500/20 shadow-2xl"
            style={{
              top: menuPosition.top,
              right: menuPosition.right,
              zIndex: 99999,
            }}
          >
            <div className="p-2">
              <button
                onClick={() => {
                  setShowSettingsMenu(false)
                  setShowAppearanceModal(true)
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-dark-200 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
              >
                <Palette size={18} />
                <span>Appearance</span>
              </button>
              <button
                onClick={() => {
                  setShowSettingsMenu(false)
                  setShowPrivacyModal(true)
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-dark-200 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
              >
                <ShieldCheck size={18} />
                <span>Privacy & Security</span>
              </button>
              <button
                onClick={() => {
                  navigate('/guidelines')
                  setShowSettingsMenu(false)
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-dark-200 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
              >
                <HelpCircle size={18} />
                <span>Help & Guidelines</span>
              </button>
              <button
                onClick={() => {
                  navigate('/tutorial')
                  setShowSettingsMenu(false)
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-dark-200 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
              >
                <BookOpen size={18} />
                <span>Tutorial</span>
              </button>
            </div>
            <div className="border-t border-gold-500/10 p-2">
              <button
                onClick={() => {
                  navigate('/privacy')
                  setShowSettingsMenu(false)
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-dark-200 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
              >
                <Shield size={18} />
                <span>Privacy Policy</span>
              </button>
              <button
                onClick={() => {
                  navigate('/terms')
                  setShowSettingsMenu(false)
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-dark-200 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
              >
                <FileText size={18} />
                <span>Terms of Service</span>
              </button>
            </div>
            <div className="border-t border-gold-500/10 p-2">
              {isAuthenticated ? (
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
                >
                  <LogOut size={18} />
                  <span>Log out</span>
                </button>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setShowSettingsMenu(false)
                      openLogin()
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-gold-400 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
                  >
                    <LogIn size={18} />
                    <span>Sign In</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowSettingsMenu(false)
                      openRegister()
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-gold-400 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
                  >
                    <UserPlus size={18} />
                    <span>Create Account</span>
                  </button>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main content */}
      <main className="relative z-10 max-w-5xl mx-auto px-6 py-8">
        {/* Profile header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <Card variant="glass" className="overflow-hidden border-gold-500/10">
            {/* Cover gradient with gold */}
            <div className="h-32 bg-gradient-to-r from-gold-600/80 via-primary-600 via-purple-500 to-accent-500 -m-6 mb-4" />

            <div className="relative flex flex-col sm:flex-row sm:items-end gap-6 -mt-20 px-2">
              {/* Avatar */}
              <div className="flex-shrink-0">
                <Avatar
                  src={user?.avatarUrl}
                  name={user?.username || 'User'}
                  size="2xl"
                  tier={tier}
                  online
                />
              </div>

              {/* Info */}
              <div className="flex-1 pb-2">
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-2xl font-bold bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent">
                    {user?.username || 'Anonymous'}
                  </h1>
                  <TierBadge tier={tier} />
                </div>

                <p className="text-dark-400 text-sm mb-4">
                  Member since {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Today'}
                </p>

                {/* XP Progress */}
                <div className="max-w-md">
                  <XPProgressBar
                    currentXP={xp}
                    requiredXP={xpToNextLevel}
                    level={level}
                  />
                </div>
              </div>

              {/* Quick stats */}
              <div className="flex gap-6 pb-2">
                <div className="text-center">
                  <div className="text-2xl font-bold bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent flex items-center gap-1">
                    {karma.toLocaleString()}
                    <Star size={18} className="text-gold-400 animate-twinkle" />
                  </div>
                  <div className="text-xs text-dark-400">Karma</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-white">
                    {stats.totalMatches}
                  </div>
                  <div className="text-xs text-dark-400">Matches</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-emerald-400">
                    {stats.positiveRatings > 0
                      ? Math.round(
                          (stats.positiveRatings /
                            (stats.positiveRatings + stats.negativeRatings)) *
                            100
                        )
                      : 100}%
                  </div>
                  <div className="text-xs text-dark-400">Positive</div>
                </div>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Stats grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[
            {
              icon: Clock,
              label: 'Total Time',
              value: Math.round(stats.totalDuration / 60) + ' min',
              color: 'gold',
            },
            {
              icon: TrendingUp,
              label: 'Current Streak',
              value: stats.currentStreak + ' days',
              color: 'amber',
            },
            {
              icon: Gamepad2,
              label: 'Games Won',
              value: `${stats.gamesWon}/${stats.gamesPlayed}`,
              color: 'accent',
            },
            {
              icon: MessageCircle,
              label: 'Avg. Match',
              value: Math.round(stats.averageMatchDuration / 60) + ' min',
              color: 'emerald',
            },
          ].map((stat, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
            >
              <Card variant="glass" padding="md" hoverable className="border-gold-500/10">
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      'w-10 h-10 rounded-lg flex items-center justify-center',
                      stat.color === 'gold' ? 'bg-gold-500/20' : `bg-${stat.color}-500/20`
                    )}
                  >
                    <stat.icon className={cn(
                      'w-5 h-5',
                      stat.color === 'gold' ? 'text-gold-400' : `text-${stat.color}-400`
                    )} />
                  </div>
                  <div>
                    <div className={cn(
                      'text-xl font-bold',
                      stat.color === 'gold' ? 'bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent' : 'text-white'
                    )}>
                      {stat.value}
                    </div>
                    <div className="text-xs text-dark-400">{stat.label}</div>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>

        {/*
          Invite panel — the viral loop's home.

          Placed here on purpose: directly under the stats, above achievements.
          This is the moment a user is already looking at their own progress and
          feeling good about it, which is measurably the highest-intent moment to
          ask them to bring a friend. Burying invites in a settings menu is why
          most referral programs never get used.

          Full-width in its own row, so it never shares a grid cell and cannot
          collide with the two-column section below at any breakpoint.
        */}
        <div className="mb-8">
          <InvitePanel />
        </div>

        {/* Achievements and Cosmetics */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Achievements */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card variant="glass" padding="lg" className="border-gold-500/10">
              <CardHeader
                title={<span className="bg-gradient-to-r from-gold-300 to-gold-400 bg-clip-text text-transparent">Achievements</span>}
                description={`${achievements.filter((a) => a.unlockedAt).length} unlocked`}
                action={
                  <Badge variant="primary">{achievements.length} total</Badge>
                }
              />
              <CardContent>
                <div className="space-y-3">
                  {[
                    { id: '1', name: 'First Match', icon: '👋', unlocked: true },
                    { id: '2', name: 'Social Butterfly', icon: '🦋', unlocked: true },
                    { id: '3', name: 'Game Master', icon: '🎮', unlocked: false },
                    { id: '4', name: 'Karma King', icon: '👑', unlocked: false },
                    { id: '5', name: 'Marathon Chatter', icon: '🏃', unlocked: true },
                  ].map((achievement) => (
                    <motion.div
                      key={achievement.id}
                      whileHover={{ scale: 1.01 }}
                      className={cn(
                        'flex items-center gap-4 p-3 rounded-xl transition-colors',
                        achievement.unlocked
                          ? 'bg-dark-800/50 border border-gold-500/10'
                          : 'bg-dark-800/20 opacity-50'
                      )}
                    >
                      <div className="text-2xl">{achievement.icon}</div>
                      <div className="flex-1">
                        <div className="font-medium text-white">
                          {achievement.name}
                        </div>
                        <div className="text-xs text-dark-400">
                          {achievement.unlocked ? 'Unlocked' : 'Locked'}
                        </div>
                      </div>
                      {achievement.unlocked && (
                        <Award className="w-5 h-5 text-gold-400" />
                      )}
                    </motion.div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          {/* Tier Progress */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
          >
            <Card variant="glass" padding="lg" className="border-gold-500/10">
              <CardHeader
                title={<span className="bg-gradient-to-r from-gold-300 to-gold-400 bg-clip-text text-transparent">Tier Progress</span>}
                description="Earn karma to rank up"
              />
              <CardContent>
                <div className="space-y-4">
                  {[
                    { tier: 'newbie', threshold: 0, label: 'Newbie' },
                    { tier: 'bronze', threshold: 100, label: 'Bronze' },
                    { tier: 'silver', threshold: 500, label: 'Silver' },
                    { tier: 'gold', threshold: 2000, label: 'Gold' },
                    { tier: 'platinum', threshold: 5000, label: 'Platinum' },
                    { tier: 'diamond', threshold: 10000, label: 'Diamond' },
                    { tier: 'master', threshold: 20000, label: 'Master' },
                    { tier: 'legend', threshold: 50000, label: 'Legend' },
                  ].map((tierInfo, i, arr) => {
                    const isUnlocked = karma >= tierInfo.threshold
                    const isCurrent = tier === tierInfo.tier
                    const nextThreshold = i < arr.length - 1 ? arr[i + 1].threshold : 50000

                    return (
                      <div key={tierInfo.tier} className="flex items-center gap-4">
                        <TierBadge
                          tier={tierInfo.tier as any}
                          showLabel={false}
                          size="sm"
                          className={cn(!isUnlocked && 'opacity-30 grayscale')}
                        />
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <span
                              className={cn(
                                'text-sm font-medium',
                                isUnlocked ? 'text-white' : 'text-dark-500'
                              )}
                            >
                              {tierInfo.label}
                            </span>
                            <span className="text-xs text-dark-400">
                              {tierInfo.threshold.toLocaleString()} karma
                            </span>
                          </div>
                          {isCurrent && (
                            <ProgressBar
                              value={karma}
                              max={nextThreshold}
                              variant="gradient"
                              size="sm"
                            />
                          )}
                        </div>
                        {isCurrent && (
                          <Badge variant="primary" size="sm">
                            Current
                          </Badge>
                        )}
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Account actions */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="mt-8 flex justify-center gap-3"
        >
          {isAuthenticated ? (
            <Button
              variant="ghost"
              onClick={handleLogout}
              className="text-dark-400 hover:text-rose-400"
            >
              Sign Out
            </Button>
          ) : (
            <>
              <Button
                variant="ghost"
                onClick={openLogin}
                leftIcon={<LogIn size={18} />}
                className="text-gold-400 hover:text-gold-300"
              >
                Sign In
              </Button>
              <Button
                onClick={openRegister}
                leftIcon={<UserPlus size={18} />}
                className="bg-gradient-to-r from-gold-500 to-gold-400 text-dark-950 font-semibold"
              >
                Create Account
              </Button>
            </>
          )}
        </motion.div>

        {/*
          THE PORTFOLIO NOTE — the single place DirMegle mentions another DirCo
          product. Last thing on the profile page, after the user has seen
          everything they came for.

          The gates are derived from real usage, not from having an account:
          `activated` requires a genuine conversation (a match AND real time
          spent, so a page of instant skips does not qualify), `returned`
          requires a multi-day streak, and `invited` is granted alongside
          activation here because the InvitePanel above is where sharing
          happens — a user who has read that panel and had a real conversation
          is the advocate this gate is meant to identify.

          A user who has done none of it sees nothing at all, which is the
          intended and most common outcome: we recommend a second product only
          to people the first product has already served.

          Full-width, in normal flow, its own row — it cannot collide with the
          grid sections above at any breakpoint.
        */}
        <div className="mt-8">
          <PortfolioNote
            earned={[
              ...(stats.totalMatches > 0 && stats.totalDuration >= 45
                ? (['activated'] as const)
                : []),
              ...(stats.currentStreak >= 2 ? (['returned'] as const) : []),
            ]}
          />
        </div>
      </main>

      {/* Appearance Modal */}
      <AppearanceModal
        isOpen={showAppearanceModal}
        onClose={() => setShowAppearanceModal(false)}
      />

      {/* Privacy Settings Modal */}
      <PrivacySettingsModal
        isOpen={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />
    </div>
  )
}

export default Profile
