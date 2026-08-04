import { useState, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Camera,
  Save,
  X,
  Twitter,
  Instagram,
  Youtube,
  Globe,
  Twitch,
  Github,
  CheckCircle,
  MapPin,
  User,
} from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { TierBadge } from '@/components/ui/Badge'
import { CountrySelector } from '@/components/ui/CountrySelector'
import { useAuthStore } from '@/stores/authStore'
import { useUserStore } from '@/stores/userStore'
import { useAuthModal } from '@/components/auth'
import { cn } from '@/lib/utils'

interface SocialLink {
  platform: string
  url: string
  icon: typeof Twitter
  placeholder: string
  color: string
}

const SOCIAL_PLATFORMS: SocialLink[] = [
  { platform: 'twitter', url: '', icon: Twitter, placeholder: 'https://twitter.com/username', color: 'text-sky-400' },
  { platform: 'instagram', url: '', icon: Instagram, placeholder: 'https://instagram.com/username', color: 'text-pink-400' },
  { platform: 'youtube', url: '', icon: Youtube, placeholder: 'https://youtube.com/@channel', color: 'text-red-400' },
  { platform: 'twitch', url: '', icon: Twitch, placeholder: 'https://twitch.tv/username', color: 'text-purple-400' },
  { platform: 'github', url: '', icon: Github, placeholder: 'https://github.com/username', color: 'text-gray-400' },
  { platform: 'website', url: '', icon: Globe, placeholder: 'https://yourwebsite.com', color: 'text-emerald-400' },
]

export function EditProfile() {
  const navigate = useNavigate()
  const { user, isAuthenticated, setUser } = useAuthStore()
  const { tier } = useUserStore()
  const { openLogin } = useAuthModal()
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Redirect unauthenticated users - prompt to sign in
  useEffect(() => {
    if (!isAuthenticated) {
      openLogin()
      navigate('/lobby')
    }
  }, [isAuthenticated, openLogin, navigate])

  const [avatarPreview, setAvatarPreview] = useState<string | null>(user?.avatarUrl || null)
  const [_avatarFile, setAvatarFile] = useState<File | null>(null)
  const [username, setUsername] = useState(user?.username || '')
  const [bio, setBio] = useState('')
  const [sex, setSex] = useState<'male' | 'female' | ''>(user?.sex || '')
  const [country, setCountry] = useState(user?.country || '')
  const [countryCode, setCountryCode] = useState(user?.countryCode || '')
  const [socialLinks, setSocialLinks] = useState<Record<string, string>>({})
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const handleAvatarClick = () => {
    fileInputRef.current?.click()
  }

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setError('Please select an image file')
      return
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be less than 5MB')
      return
    }

    setAvatarFile(file)
    setError(null)

    // Create preview
    const reader = new FileReader()
    reader.onloadend = () => {
      setAvatarPreview(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  const handleRemoveAvatar = () => {
    setAvatarPreview(null)
    setAvatarFile(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleSocialLinkChange = (platform: string, url: string) => {
    setSocialLinks((prev) => ({
      ...prev,
      [platform]: url,
    }))
  }

  const handleSave = async () => {
    setIsSaving(true)
    setError(null)
    setSuccess(false)

    try {
      const apiUrl = import.meta.env.VITE_API_URL || ''

      // Get auth token from localStorage
      const authData = localStorage.getItem('dirmegle-auth')
      let token = ''
      if (authData) {
        try {
          const parsed = JSON.parse(authData)
          token = parsed.state?.token || ''
        } catch {
          token = authData
        }
      }

      if (!token) {
        throw new Error('Not authenticated. Please log in again.')
      }

      // Build update payload
      const updatePayload: Record<string, unknown> = {}

      // If avatar was uploaded, convert to data URL for now
      // In production, this would upload to a file service first
      if (avatarPreview && avatarPreview !== user?.avatarUrl) {
        updatePayload.avatarUrl = avatarPreview
      }

      // Add username if changed
      if (username && username !== user?.username) {
        updatePayload.username = username
      }

      // Add bio
      if (bio) {
        updatePayload.bio = bio
      }

      // Add sex if set
      if (sex) {
        updatePayload.sex = sex
      }

      // Add country if set
      if (countryCode) {
        updatePayload.country = country
        updatePayload.countryCode = countryCode
      }

      // Add social links - filter out empty values
      const filteredSocialLinks = Object.fromEntries(
        Object.entries(socialLinks).filter(([, v]) => v && v.trim() !== '')
      )
      if (Object.keys(filteredSocialLinks).length > 0) {
        updatePayload.socialLinks = filteredSocialLinks
      }

      if (Object.keys(updatePayload).length === 0) {
        // No changes to save
        navigate('/profile')
        return
      }

      const response = await fetch(`${apiUrl}/api/users/me`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatePayload),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error?.message || data.error?.details?.[0]?.message || 'Failed to update profile')
      }

      if (data.success && data.data) {
        // Update the user in auth store with new data
        if (user) {
          setUser({
            ...user,
            username: data.data.username || user.username,
            avatarUrl: data.data.avatarUrl || user.avatarUrl,
            sex: data.data.sex || user.sex,
            country: data.data.country || user.country,
            countryCode: data.data.countryCode || user.countryCode,
          })
        }

        setSuccess(true)
        // Navigate after a brief delay to show success state
        setTimeout(() => {
          navigate('/profile')
        }, 1000)
        return
      }

      navigate('/profile')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile')
    } finally {
      setIsSaving(false)
    }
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
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => navigate('/profile')}
            className="flex items-center gap-2 text-dark-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={20} />
            <span>Cancel</span>
          </motion.button>

          <h1 className="text-lg font-semibold text-white">Edit Profile</h1>

          <Button
            size="sm"
            leftIcon={<Save size={18} />}
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? 'Saving...' : 'Save'}
          </Button>
        </div>
      </header>

      {/* Main content */}
      <main className="relative z-10 max-w-3xl mx-auto px-6 py-8">
        {/* Success message */}
        {success && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-3"
          >
            <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            <p className="text-emerald-400 text-sm">Profile updated successfully!</p>
          </motion.div>
        )}

        {/* Error message */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center gap-3"
          >
            <X className="w-5 h-5 text-rose-400 flex-shrink-0" />
            <p className="text-rose-400 text-sm">{error}</p>
          </motion.div>
        )}

        {/* Avatar section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <Card variant="glass" padding="lg">
            <h2 className="text-lg font-semibold text-white mb-6">Profile Picture</h2>

            <div className="flex items-center gap-6">
              <div className="relative">
                <Avatar
                  src={avatarPreview}
                  name={username || 'User'}
                  size="2xl"
                  tier={tier}
                />
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={handleAvatarClick}
                  className="absolute bottom-0 right-0 w-10 h-10 rounded-full bg-primary-600 hover:bg-primary-500 flex items-center justify-center shadow-lg transition-colors"
                >
                  <Camera size={18} className="text-white" />
                </motion.button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </div>

              <div className="flex-1">
                <p className="text-sm text-dark-300 mb-3">
                  Upload a profile picture. Recommended size: 256x256px. Max size: 5MB.
                </p>
                <div className="flex items-center gap-3">
                  <Button variant="secondary" size="sm" onClick={handleAvatarClick}>
                    Upload Image
                  </Button>
                  {avatarPreview && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveAvatar}
                      className="text-rose-400 hover:text-rose-300"
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Basic info section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-8"
        >
          <Card variant="glass" padding="lg">
            <h2 className="text-lg font-semibold text-white mb-6">Basic Information</h2>

            <div className="space-y-6">
              {/* Username */}
              <div>
                <label htmlFor="username" className="block text-sm font-medium text-dark-300 mb-2">
                  Display Name
                </label>
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  maxLength={30}
                  className="w-full px-4 py-3 rounded-xl bg-dark-800/50 border border-dark-700 text-white placeholder-dark-500 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all"
                  placeholder="Enter your display name"
                />
                <p className="mt-1 text-xs text-dark-500">{username.length}/30 characters</p>
              </div>

              {/* Bio */}
              <div>
                <label htmlFor="bio" className="block text-sm font-medium text-dark-300 mb-2">
                  Bio
                </label>
                <textarea
                  id="bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={200}
                  rows={4}
                  className="w-full px-4 py-3 rounded-xl bg-dark-800/50 border border-dark-700 text-white placeholder-dark-500 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all resize-none"
                  placeholder="Tell others a bit about yourself..."
                />
                <p className="mt-1 text-xs text-dark-500">{bio.length}/200 characters</p>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Sex & Country section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="mb-8"
        >
          <Card variant="glass" padding="lg">
            <div className="flex items-center gap-2 mb-6">
              <User size={18} className="text-gold-400" />
              <h2 className="text-lg font-semibold text-white">Identity & Location</h2>
            </div>

            <div className="space-y-6">
              {/* Sex selector */}
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-2">
                  Sex
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {(['male', 'female'] as const).map((s) => (
                    <motion.button
                      key={s}
                      type="button"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSex(s)}
                      className={cn(
                        'flex items-center justify-center gap-2 py-3 rounded-xl border transition-all font-medium text-sm',
                        sex === s
                          ? 'bg-gold-500/20 border-gold-500/60 text-gold-300 shadow-[0_0_0_2px_rgba(234,179,8,0.15)]'
                          : 'bg-dark-800 border-dark-600 text-dark-400 hover:border-dark-500 hover:text-dark-200'
                      )}
                    >
                      <span className="text-lg">{s === 'male' ? '\u2642' : '\u2640'}</span>
                      <span className="capitalize">{s}</span>
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* Country */}
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <MapPin size={14} className="text-dark-400" />
                  <label className="block text-sm font-medium text-dark-300">Country</label>
                </div>
                <CountrySelector
                  value={countryCode}
                  onChange={(code, name) => { setCountryCode(code); setCountry(name) }}
                  placeholder="Select your country"
                />
                <p className="mt-2 text-xs text-dark-500">Used for country-based matchmaking preferences</p>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Social links section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mb-8"
        >
          <Card variant="glass" padding="lg">
            <h2 className="text-lg font-semibold text-white mb-2">Social Links</h2>
            <p className="text-sm text-dark-400 mb-6">
              Add your social media profiles so others can connect with you.
            </p>

            <div className="space-y-4">
              {SOCIAL_PLATFORMS.map((social) => (
                <div key={social.platform} className="flex items-center gap-3">
                  <div
                    className={cn(
                      'w-10 h-10 rounded-lg flex items-center justify-center bg-dark-800',
                      social.color
                    )}
                  >
                    <social.icon size={20} />
                  </div>
                  <input
                    type="url"
                    value={socialLinks[social.platform] || ''}
                    onChange={(e) => handleSocialLinkChange(social.platform, e.target.value)}
                    placeholder={social.placeholder}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-dark-800/50 border border-dark-700 text-white placeholder-dark-500 focus:outline-none focus:ring-2 focus:ring-primary-500/50 focus:border-primary-500 transition-all text-sm"
                  />
                </div>
              ))}
            </div>
          </Card>
        </motion.div>

        {/* Tier badge display */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <Card variant="glass" padding="lg">
            <h2 className="text-lg font-semibold text-white mb-2">Profile Badge</h2>
            <p className="text-sm text-dark-400 mb-6">
              Your tier badge is displayed on your profile and in matches.
            </p>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-dark-800/50">
              <TierBadge tier={tier} size="lg" />
              <div>
                <p className="text-white font-medium capitalize">{tier} Tier</p>
                <p className="text-sm text-dark-400">
                  Earn more karma to rank up and unlock new badges.
                </p>
              </div>
            </div>
          </Card>
        </motion.div>
      </main>
    </div>
  )
}

export default EditProfile
