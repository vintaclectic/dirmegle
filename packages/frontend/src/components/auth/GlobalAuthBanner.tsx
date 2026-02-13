import { motion } from 'framer-motion'
import { LogIn, UserPlus, Sparkles } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useAuthModal } from './useAuthModal'

/**
 * A compact, persistent banner that appears at the top of every page
 * when the user is not authenticated. Non-intrusive but always accessible.
 * Does not render on the Landing page or Auth page (they have their own flows).
 */
export function GlobalAuthBanner() {
  const { isAuthenticated } = useAuthStore()
  const { openLogin, openRegister } = useAuthModal()

  // Don't show if user is already authenticated
  if (isAuthenticated) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.2 }}
      className="relative z-40 bg-gradient-to-r from-gold-500/10 via-dark-900/95 to-gold-500/10 border-b border-gold-500/20 backdrop-blur-xl"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
        {/* Left: Message */}
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles size={16} className="text-gold-400 flex-shrink-0" />
          <p className="text-sm text-dark-200 truncate">
            <span className="hidden sm:inline">Sign in to save matches, earn karma, and unlock all features.</span>
            <span className="sm:hidden">Sign in for the full experience.</span>
          </p>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={openLogin}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-gold-300 hover:text-gold-200 hover:bg-gold-500/10 transition-colors"
          >
            <LogIn size={15} />
            <span>Sign In</span>
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={openRegister}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold bg-gradient-to-r from-gold-500 to-gold-400 text-dark-950 hover:from-gold-400 hover:to-gold-300 transition-all shadow-sm"
          >
            <UserPlus size={15} />
            <span className="hidden sm:inline">Sign Up</span>
            <span className="sm:hidden">Join</span>
          </motion.button>
        </div>
      </div>
    </motion.div>
  )
}

export default GlobalAuthBanner
