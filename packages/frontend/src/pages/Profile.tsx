import { motion } from 'framer-motion'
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
} from 'lucide-react'
import { Card, CardHeader, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, TierBadge } from '@/components/ui/Badge'
import { ProgressBar, XPProgressBar } from '@/components/ui/ProgressBar'
import { useAuthStore } from '@/stores/authStore'
import { useUserStore } from '@/stores/userStore'
import { cn } from '@/lib/utils'

export function Profile() {
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const { karma, level, xp, xpToNextLevel, tier, stats, achievements } = useUserStore()

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-dark-950">
      {/* Background */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary-500/5 rounded-full blur-[150px]" />
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-accent-500/5 rounded-full blur-[120px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-dark-800">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => navigate('/lobby')}
            className="flex items-center gap-2 text-dark-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={20} />
            <span>Back to Lobby</span>
          </motion.button>

          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" leftIcon={<Settings size={18} />}>
              Settings
            </Button>
            <Button variant="secondary" size="sm" leftIcon={<Edit3 size={18} />}>
              Edit Profile
            </Button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="relative z-10 max-w-5xl mx-auto px-6 py-8">
        {/* Profile header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <Card variant="glass" className="overflow-hidden">
            {/* Cover gradient */}
            <div className="h-32 bg-gradient-to-r from-primary-600 via-purple-500 to-accent-500 -m-6 mb-4" />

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
                  <h1 className="text-2xl font-bold text-white">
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
                  <div className="text-2xl font-bold text-white flex items-center gap-1">
                    {karma.toLocaleString()}
                    <Star size={18} className="text-yellow-400" />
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
              color: 'primary',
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
              <Card variant="glass" padding="md" hoverable>
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      'w-10 h-10 rounded-lg flex items-center justify-center',
                      `bg-${stat.color}-500/20`
                    )}
                  >
                    <stat.icon className={`w-5 h-5 text-${stat.color}-400`} />
                  </div>
                  <div>
                    <div className="text-xl font-bold text-white">{stat.value}</div>
                    <div className="text-xs text-dark-400">{stat.label}</div>
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Achievements and Cosmetics */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Achievements */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card variant="glass" padding="lg">
              <CardHeader
                title="Achievements"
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
                          ? 'bg-dark-800/50'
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
                        <Award className="w-5 h-5 text-primary-400" />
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
            <Card variant="glass" padding="lg">
              <CardHeader
                title="Tier Progress"
                description="Earn karma to rank up"
              />
              <CardContent>
                <div className="space-y-4">
                  {[
                    { tier: 'bronze', threshold: 0, label: 'Bronze' },
                    { tier: 'silver', threshold: 500, label: 'Silver' },
                    { tier: 'gold', threshold: 2000, label: 'Gold' },
                    { tier: 'platinum', threshold: 5000, label: 'Platinum' },
                    { tier: 'diamond', threshold: 10000, label: 'Diamond' },
                    { tier: 'master', threshold: 20000, label: 'Master' },
                    { tier: 'legend', threshold: 50000, label: 'Legend' },
                  ].map((tierInfo, i) => {
                    const isUnlocked = karma >= tierInfo.threshold
                    const isCurrent = tier === tierInfo.tier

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
                              max={
                                i < 6
                                  ? [500, 2000, 5000, 10000, 20000, 50000][i]
                                  : 50000
                              }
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
          className="mt-8 flex justify-center"
        >
          <Button
            variant="ghost"
            onClick={handleLogout}
            className="text-dark-400 hover:text-rose-400"
          >
            Sign Out
          </Button>
        </motion.div>
      </main>
    </div>
  )
}

export default Profile
