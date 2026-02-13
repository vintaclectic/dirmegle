import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { useAuthStore } from '../stores/authStore'

export function EditProfile() {
  const navigate = useNavigate()
  const { user, setUser } = useAuthStore()
  const [formData, setFormData] = useState({
    username: user?.username || '',
    email: user?.email || '',
    bio: '',
  })
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user?.avatarUrl || null)
  const [isSaving, setIsSaving] = useState(false)

  const handleTakePhoto = async () => {
    try {
      await Haptics.impact({ style: ImpactStyle.Light })

      const image = await Camera.getPhoto({
        quality: 80,
        allowEditing: true,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Prompt,
      })

      if (image.dataUrl) {
        setAvatarPreview(image.dataUrl)
      }
    } catch (error) {
      console.error('Camera error:', error)
    }
  }

  const handleSave = async () => {
    setIsSaving(true)

    try {
      await Haptics.impact({ style: ImpactStyle.Medium })
    } catch {}

    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1000))

    if (user) {
      setUser({
        ...user,
        username: formData.username,
        email: formData.email,
        avatarUrl: avatarPreview || user.avatarUrl,
      })
    }

    setIsSaving(false)
    navigate('/profile')
  }

  return (
    <div className="min-h-screen bg-dark-950">
      {/* Header */}
      <div className="px-6 pt-12 pb-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate(-1)}
            className="p-2 -ml-2 rounded-xl"
          >
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="text-xl font-semibold text-white">Edit Profile</h1>
          <div className="w-10" />
        </div>
      </div>

      {/* Avatar */}
      <div className="px-6 py-6">
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={handleTakePhoto}
          className="relative w-32 h-32 mx-auto rounded-full overflow-hidden"
        >
          {avatarPreview ? (
            <img src={avatarPreview} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center">
              <span className="text-4xl font-bold text-white">
                {formData.username?.charAt(0).toUpperCase() || '?'}
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
        </motion.button>
        <p className="text-center text-sm text-dark-400 mt-3">Tap to change photo</p>
      </div>

      {/* Form */}
      <div className="px-6 space-y-4">
        <div>
          <label className="block text-sm text-dark-400 mb-2">Username</label>
          <input
            type="text"
            value={formData.username}
            onChange={(e) => setFormData({ ...formData, username: e.target.value })}
            className="w-full px-4 py-3 rounded-xl bg-dark-900 border border-dark-700 text-white placeholder-dark-500 focus:border-primary-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm text-dark-400 mb-2">Email</label>
          <input
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            className="w-full px-4 py-3 rounded-xl bg-dark-900 border border-dark-700 text-white placeholder-dark-500 focus:border-primary-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-sm text-dark-400 mb-2">Bio</label>
          <textarea
            value={formData.bio}
            onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
            rows={3}
            className="w-full px-4 py-3 rounded-xl bg-dark-900 border border-dark-700 text-white placeholder-dark-500 focus:border-primary-500 focus:outline-none resize-none"
            placeholder="Tell us about yourself..."
          />
        </div>
      </div>

      {/* Save Button */}
      <div className="px-6 pt-8 pb-8 safe-area-bottom">
        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={handleSave}
          disabled={isSaving}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-primary-500 to-accent-500 text-white font-semibold disabled:opacity-50"
        >
          {isSaving ? 'Saving...' : 'Save Changes'}
        </motion.button>
      </div>
    </div>
  )
}

export default EditProfile
