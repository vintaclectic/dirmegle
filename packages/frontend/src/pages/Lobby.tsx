import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, Settings, Bell } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { LogoIcon } from '@/components/ui/Logo'
import { Card } from '@/components/ui/Card'
import { Avatar } from '@/components/ui/Avatar'
import { XPProgressBar } from '@/components/ui/ProgressBar'
import { TierBadge } from '@/components/ui/Badge'
import { ModeSelector } from '@/components/lobby/ModeSelector'
import { InterestTags } from '@/components/lobby/InterestTags'
import { VibeSelector } from '@/components/lobby/VibeSelector'
import { MatchmakingStatus } from '@/components/lobby/MatchmakingStatus'
import { useMatchStore } from '@/stores/matchStore'
import { useUserStore } from '@/stores/userStore'
import { useAuthStore } from '@/stores/authStore'
import { useMatchmaking } from '@/hooks/useMatchmaking'

export function Lobby() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { karma, level, xp, xpToNextLevel, tier } = useUserStore()
  const { mode, setMode, selectedInterests, setSelectedInterests, selectedVibe, setSelectedVibe } = useMatchStore()
  const { isQueuing, queueStatus, joinQueue, leaveQueue } = useMatchmaking()

  const handleToggleInterest = (interest: string) => {
    if (selectedInterests.includes(interest)) {
      setSelectedInterests(selectedInterests.filter((i) => i !== interest))
    } else if (selectedInterests.length < 5) {
      setSelectedInterests([...selectedInterests, interest])
    }
  }

  const handleStartMatching = () => {
    joinQueue({
      mode,
      interests: selectedInterests,
      vibe: selectedVibe || undefined,
    })
  }

  return (
    <div className="min-h-screen bg-dark-950">
      {/* Background effects */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <motion.div
          className="absolute top-0 left-0 w-[500px] h-[500px] bg-primary-500/10 rounded-full blur-[150px]"
          animate={{ x: [0, 100, 0], y: [0, 50, 0] }}
          transition={{ duration: 20, repeat: Infinity }}
        />
        <motion.div
          className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-accent-500/10 rounded-full blur-[120px]"
          animate={{ x: [0, -50, 0], y: [0, -100, 0] }}
          transition={{ duration: 15, repeat: Infinity }}
        />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-dark-800">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <LogoIcon size="md" />
            <span className="text-2xl font-bold text-white">Dirmegle</span>
          </div>

          {/* User info */}
          <div className="flex items-center gap-4">
            {/* Notifications */}
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="relative p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-800 transition-colors"
            >
              <Bell size={20} />
              <span className="absolute top-1 right-1 w-2 h-2 bg-primary-500 rounded-full" />
            </motion.button>

            {/* Settings */}
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-800 transition-colors"
            >
              <Settings size={20} />
            </motion.button>

            {/* Profile */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              onClick={() => navigate('/profile')}
              className="flex items-center gap-3 p-2 pr-4 rounded-xl bg-dark-800 hover:bg-dark-700 transition-colors"
            >
              <Avatar
                src={user?.avatarUrl}
                name={user?.username || 'User'}
                size="sm"
                tier={tier}
              />
              <div className="text-left hidden sm:block">
                <div className="text-sm font-medium text-white">{user?.username || 'Guest'}</div>
                <div className="text-xs text-dark-400">Level {level}</div>
              </div>
            </motion.button>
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
            {/* Profile card */}
            <Card variant="glass" className="overflow-hidden">
              {/* Header gradient */}
              <div className="h-20 bg-gradient-to-r from-primary-600 to-accent-500 -m-6 mb-4" />

              <div className="relative -mt-14 flex flex-col items-center">
                <Avatar
                  src={user?.avatarUrl}
                  name={user?.username || 'User'}
                  size="xl"
                  tier={tier}
                  online
                />

                <h3 className="text-xl font-bold text-white mt-3">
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

                {/* Stats */}
                <div className="grid grid-cols-3 gap-4 w-full mt-6 pt-6 border-t border-dark-700">
                  <div className="text-center">
                    <div className="text-xl font-bold text-white">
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

            {/* Quick stats */}
            <Card variant="glass" padding="md">
              <h4 className="font-semibold text-white mb-4">Today's Activity</h4>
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
                  <span className="text-primary-400 font-medium">+320</span>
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
            {/* Header */}
            <div>
              <h1 className="text-3xl font-bold text-white mb-2">Ready to Connect?</h1>
              <p className="text-dark-400">
                Choose your mode, select your interests, and find your perfect match
              </p>
            </div>

            {/* Mode selector */}
            <Card variant="glass" padding="lg">
              <h3 className="text-lg font-semibold text-white mb-4">Choose Mode</h3>
              <ModeSelector
                selectedMode={mode}
                onSelectMode={setMode}
              />
            </Card>

            {/* Vibe selector */}
            <Card variant="glass" padding="lg">
              <VibeSelector
                selectedVibe={selectedVibe}
                onSelectVibe={setSelectedVibe}
              />
            </Card>

            {/* Interest tags */}
            <Card variant="glass" padding="lg">
              <InterestTags
                selectedInterests={selectedInterests}
                onToggleInterest={handleToggleInterest}
                maxSelections={5}
              />
            </Card>

            {/* Start button */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <Button
                size="xl"
                fullWidth
                onClick={handleStartMatching}
                rightIcon={<ArrowRight size={22} />}
                className="py-5 text-lg"
              >
                Start Matching
              </Button>

              <p className="text-center text-dark-500 text-sm mt-3">
                {selectedInterests.length > 0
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
    </div>
  )
}

export default Lobby
