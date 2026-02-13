import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, Settings, AlertCircle, LogIn, LogOut, User, UserPlus, Palette, HelpCircle, BookOpen, Shield, ShieldCheck, FileText, Sparkles, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Logo } from '@/components/ui/Logo'
import { Card } from '@/components/ui/Card'
import { Avatar } from '@/components/ui/Avatar'
import { XPProgressBar } from '@/components/ui/ProgressBar'
import { TierBadge } from '@/components/ui/Badge'
import { ModeSelector } from '@/components/lobby/ModeSelector'
import { InterestTags } from '@/components/lobby/InterestTags'
import { VibeSelector } from '@/components/lobby/VibeSelector'
import { MatchmakingStatus } from '@/components/lobby/MatchmakingStatus'
import { OnlineUsersCounter } from '@/components/lobby/OnlineUsersCounter'
import { NotificationDropdown } from '@/components/notifications/NotificationDropdown'
import { AppearanceModal } from '@/components/AppearanceModal'
import { PrivacySettingsModal } from '@/components/PrivacySettingsModal'
import { useAuthModal } from '@/components/auth'
import { useMatchStore } from '@/stores/matchStore'
import { useUserStore } from '@/stores/userStore'
import { useAuthStore } from '@/stores/authStore'
import { useMatchmaking } from '@/hooks/useMatchmaking'
import { SparkleEffect, GlowOrb, ParticleField } from '@/components/effects'

export function Lobby() {
  const navigate = useNavigate()
  const { user, isAuthenticated, logout } = useAuthStore()
  const { karma, level, xp, xpToNextLevel, tier } = useUserStore()
  const { mode, setMode, selectedInterests, setSelectedInterests, selectedVibe, setSelectedVibe, status, matchId } = useMatchStore()
  const { isQueuing, queueStatus, error, joinQueue, leaveQueue, forceReset } = useMatchmaking()
  const { openLogin, openRegister } = useAuthModal()

  const [showSettingsMenu, setShowSettingsMenu] = useState(false)
  const [showAppearanceModal, setShowAppearanceModal] = useState(false)
  const [showPrivacyModal, setShowPrivacyModal] = useState(false)
  const settingsMenuRef = useRef<HTMLDivElement>(null)

  // Navigate to match page when match is found
  useEffect(() => {
    if (status === 'connected' && matchId) {
      console.log('[Lobby] Match connected, navigating to /match')
      navigate('/match')
    }
  }, [status, matchId, navigate])

  // Close menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(event.target as Node)) {
        setShowSettingsMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  const handleToggleInterest = (interest: string) => {
    if (selectedInterests.includes(interest)) {
      setSelectedInterests(selectedInterests.filter((i) => i !== interest))
    } else if (selectedInterests.length < 5) {
      setSelectedInterests([...selectedInterests, interest])
    }
  }

  const handleStartMatching = () => {
    console.log('[Lobby] Start Matching clicked')
    console.log('[Lobby] isAuthenticated:', isAuthenticated)
    console.log('[Lobby] isQueuing:', isQueuing)

    // Check if user is authenticated - open modal instead of navigating away
    if (!isAuthenticated) {
      console.log('[Lobby] Not authenticated, opening auth modal')
      openLogin()
      return
    }

    console.log('[Lobby] Calling joinQueue with mode:', mode)
    joinQueue({
      mode,
      interests: selectedInterests,
      vibe: selectedVibe || undefined,
    })
  }

  return (
    <div className="min-h-screen bg-dark-950">
      {/* Background effects with luxury feel */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {/* Glow orbs */}
        <GlowOrb color="gold" size="xl" position={{ x: '5%', y: '20%' }} />
        <GlowOrb color="primary" size="lg" position={{ x: '90%', y: '60%' }} />
        <GlowOrb color="mixed" size="lg" position={{ x: '50%', y: '90%' }} />

        {/* Subtle sparkles */}
        <SparkleEffect count={15} colors={['gold', 'white']} minSize={2} maxSize={4} />

        {/* Rising particles */}
        <ParticleField density="low" variant="subtle" />

        {/* Grid pattern with gold tint */}
        <div
          className="absolute inset-0 opacity-[0.02]"
          style={{
            backgroundImage: `linear-gradient(rgba(234, 179, 8, 0.5) 1px, transparent 1px),
                             linear-gradient(90deg, rgba(234, 179, 8, 0.5) 1px, transparent 1px)`,
            backgroundSize: '60px 60px',
          }}
        />
      </div>

      {/* Header with gold accents */}
      <header className="relative z-30 border-b border-gold-500/10 bg-dark-950/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          {/* Logo and Online Counter */}
          <div className="flex items-center gap-4">
            <Logo size="md" variant="gold" />
            <OnlineUsersCounter variant="compact" className="hidden md:flex" />
          </div>

          {/* User info */}
          <div className="flex items-center gap-4">
            {/* Notifications */}
            <NotificationDropdown />

            {/* Settings */}
            <div className="relative z-50" ref={settingsMenuRef}>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowSettingsMenu(!showSettingsMenu)}
                className="p-2 rounded-lg text-dark-400 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
              >
                <Settings size={20} />
              </motion.button>

              {/* Settings Dropdown with gold styling */}
              <AnimatePresence>
                {showSettingsMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-56 rounded-xl bg-dark-800/95 backdrop-blur-xl border border-gold-500/20 shadow-glass-gold z-[100]"
                  >
                    <div className="p-2">
                      <button
                        onClick={() => {
                          navigate('/profile')
                          setShowSettingsMenu(false)
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-dark-200 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
                      >
                        <User size={18} />
                        <span>Profile</span>
                      </button>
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
                      <button
                        onClick={() => {
                          forceReset()
                          setShowSettingsMenu(false)
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
                      >
                        <RefreshCw size={18} />
                        <span>Reset Connection</span>
                      </button>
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
            </div>

            {/* Profile / Sign In button */}
            {isAuthenticated ? (
              <motion.button
                whileHover={{ scale: 1.02 }}
                onClick={() => navigate('/profile')}
                className="flex items-center gap-3 p-2 pr-4 rounded-xl bg-dark-800/80 border border-gold-500/20 hover:border-gold-500/40 hover:bg-dark-700/80 transition-all shadow-inner-glow-gold"
              >
                <Avatar
                  src={user?.avatarUrl}
                  name={user?.username || 'User'}
                  size="sm"
                  tier={tier}
                />
                <div className="text-left hidden sm:block">
                  <div className="text-sm font-medium bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent">
                    {user?.username || 'Guest'}
                  </div>
                  <div className="text-xs text-dark-400">Level {level}</div>
                </div>
              </motion.button>
            ) : (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={openLogin}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-500 to-gold-400 text-dark-950 font-semibold text-sm hover:from-gold-400 hover:to-gold-300 transition-all shadow-glow-gold"
              >
                <LogIn size={16} />
                <span className="hidden sm:inline">Sign In</span>
              </motion.button>
            )}
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="relative z-10 max-w-7xl mx-auto px-6 py-8">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Left sidebar - User stats */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-1 space-y-6"
          >
            {/* Profile card with gold accents */}
            <Card variant="glass" className="overflow-hidden border-gold-500/10">
              {/* Header gradient with gold */}
              <div className="h-20 bg-gradient-to-r from-gold-600/80 via-primary-600 to-accent-500 -m-6 mb-4" />

              <div className="relative -mt-14 flex flex-col items-center">
                <Avatar
                  src={user?.avatarUrl}
                  name={user?.username || 'User'}
                  size="xl"
                  tier={tier}
                  online
                />

                <h3 className="text-xl font-bold bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent mt-3">
                  {user?.username || 'Guest'}
                </h3>

                <TierBadge tier={tier} className="mt-2" />

                {/* XP Progress */}
                <div className="w-full mt-6">
                  <XPProgressBar
                    currentXP={xp}
                    requiredXP={xpToNextLevel}
                    level={level}
                  />
                </div>

                {/* Stats with gold highlight */}
                <div className="grid grid-cols-3 gap-4 w-full mt-6 pt-6 border-t border-gold-500/10">
                  <div className="text-center">
                    <div className="text-xl font-bold bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent">
                      {karma.toLocaleString()}
                    </div>
                    <div className="text-xs text-dark-400">Karma</div>
                  </div>
                  <div className="text-center">
                    <div className="text-xl font-bold text-white">127</div>
                    <div className="text-xs text-dark-400">Matches</div>
                  </div>
                  <div className="text-center">
                    <div className="text-xl font-bold text-white">4.8</div>
                    <div className="text-xs text-dark-400">Rating</div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Quick stats with gold accents */}
            <Card variant="glass" padding="md" className="border-gold-500/10">
              <h4 className="font-semibold bg-gradient-to-r from-gold-300 to-gold-400 bg-clip-text text-transparent mb-4">
                Today's Activity
              </h4>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-dark-400 text-sm">Matches</span>
                  <span className="text-white font-medium">5</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-dark-400 text-sm">Time Connected</span>
                  <span className="text-white font-medium">47 min</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-dark-400 text-sm">XP Earned</span>
                  <span className="text-gold-400 font-medium">+320</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-dark-400 text-sm">Karma</span>
                  <span className="text-emerald-400 font-medium">+45</span>
                </div>
              </div>
            </Card>
          </motion.div>

          {/* Main content */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-2 space-y-8"
          >
            {/* Header with premium badge */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-3xl font-display font-bold text-white">Ready to Connect?</h1>
                  <motion.div
                    animate={{ scale: [1, 1.1, 1] }}
                    transition={{ duration: 2, repeat: Infinity }}
                    className="px-3 py-1 rounded-full bg-gradient-to-r from-gold-500/20 to-gold-400/10 border border-gold-500/30"
                  >
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-gold-400" />
                      <span className="text-xs font-medium text-gold-300">Live</span>
                    </div>
                  </motion.div>
                </div>
                <p className="text-dark-400">
                  Choose your mode, select your interests, and find your perfect match
                </p>
              </div>

              {/* Online users counter - prominent position */}
              <OnlineUsersCounter variant="expanded" />
            </div>

            {/* Mode selector with gold styling */}
            <Card variant="glass" padding="lg" className="border-gold-500/10">
              <h3 className="text-lg font-semibold bg-gradient-to-r from-gold-300 to-gold-400 bg-clip-text text-transparent mb-4">
                Choose Mode
              </h3>
              <ModeSelector
                selectedMode={mode}
                onSelectMode={setMode}
              />
            </Card>

            {/* Vibe selector */}
            <Card variant="glass" padding="lg" className="border-gold-500/10">
              <VibeSelector
                selectedVibe={selectedVibe}
                onSelectVibe={setSelectedVibe}
              />
            </Card>

            {/* Interest tags */}
            <Card variant="glass" padding="lg" className="border-gold-500/10">
              <InterestTags
                selectedInterests={selectedInterests}
                onToggleInterest={handleToggleInterest}
                maxSelections={5}
              />
            </Card>

            {/* Start button with gold styling */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              {/* Error message */}
              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="mb-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center gap-3"
                  >
                    <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />
                    <p className="text-rose-400 text-sm">{error}</p>
                  </motion.div>
                )}
              </AnimatePresence>

              <Button
                size="xl"
                fullWidth
                onClick={handleStartMatching}
                rightIcon={isAuthenticated ? <ArrowRight size={22} /> : <LogIn size={22} />}
                className="py-5 text-lg bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 hover:from-gold-400 hover:via-gold-300 hover:to-gold-400 text-dark-950 font-bold shadow-glow-gold-lg hover:shadow-glow-gold-xl transition-all"
              >
                {isAuthenticated ? 'Start Matching' : 'Login to Match'}
              </Button>

              <p className="text-center text-dark-500 text-sm mt-3">
                {!isAuthenticated
                  ? 'Create an account or sign in to start matching'
                  : selectedInterests.length > 0
                    ? `Matching based on ${selectedInterests.length} interest${selectedInterests.length > 1 ? 's' : ''}`
                    : 'Random matching - add interests for better matches'}
              </p>
            </motion.div>
          </motion.div>
        </div>
      </main>

      {/* Matchmaking overlay */}
      <MatchmakingStatus
        isQueuing={isQueuing}
        queueStatus={queueStatus}
        onCancel={leaveQueue}
      />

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

export default Lobby
