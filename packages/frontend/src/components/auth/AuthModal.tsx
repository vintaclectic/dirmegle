import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Mail, Lock, User, X, Sparkles } from 'lucide-react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { LogoIcon } from '@/components/ui/Logo'
import { CountrySelector } from '@/components/ui/CountrySelector'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/lib/utils'
import { apiUrl, readJson } from '../../lib/apiBase'

type AuthMode = 'login' | 'register'

interface AuthModalProps {
  isOpen: boolean
  onClose: () => void
  initialMode?: AuthMode
  onSuccess?: () => void
}

export function AuthModal({ isOpen, onClose, initialMode = 'login', onSuccess }: AuthModalProps) {
  const { login, register, isLoading, error, clearError, isAuthenticated } = useAuthStore()

  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [sex, setSex] = useState<'male' | 'female' | ''>('')
  const [country, setCountry] = useState('')
  const [countryCode, setCountryCode] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  // Which social logins the server can actually complete. Start as `false` so a
  // button is never rendered before we know it works — offering a provider that
  // 500s is worse than not offering it at all.
  const [providers, setProviders] = useState({ google: false, github: false })

  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    fetch(apiUrl('/auth/providers'))
      .then(readJson<{ success: boolean; data?: { google: boolean; github: boolean } }>)
      .then((res) => {
        if (!cancelled && res.success && res.data) setProviders(res.data)
      })
      .catch(() => {
        /* leave both disabled — the email lane still works */
      })
    return () => {
      cancelled = true
    }
  }, [isOpen])

  const anySocial = providers.google || providers.github

  // Reset form when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode)
      setEmail('')
      setPassword('')
      setUsername('')
      setConfirmPassword('')
      setSex('')
      setCountry('')
      setCountryCode('')
      setLocalError(null)
      clearError()
    }
  }, [isOpen, initialMode, clearError])

  // Close modal on successful auth
  useEffect(() => {
    if (isAuthenticated && isOpen) {
      onSuccess?.()
      onClose()
    }
  }, [isAuthenticated, isOpen, onClose, onSuccess])

  // Clear errors on mode change
  useEffect(() => {
    clearError()
    setLocalError(null)
  }, [mode, clearError])

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isOpen, onClose])

  // Lock body scroll
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLocalError(null)

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match')
        return
      }
      if (password.length < 8) {
        setLocalError('Password must be at least 8 characters')
        return
      }
      if (username.length < 3) {
        setLocalError('Username must be at least 3 characters')
        return
      }
      if (!sex) {
        setLocalError('Please select your sex')
        return
      }
      if (!countryCode) {
        setLocalError('Please select your country')
        return
      }
    }

    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register(username, email, password, sex as 'male' | 'female', country, countryCode)
      }
    } catch {
      // Error is handled by the store
    }
  }

  const toggleMode = () => {
    setMode(mode === 'login' ? 'register' : 'login')
  }

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{
              type: 'spring',
              stiffness: 300,
              damping: 25,
            }}
            className="relative w-full max-w-md rounded-2xl bg-dark-900 border border-gold-500/20 shadow-2xl shadow-black/50 overflow-y-auto max-h-[90vh]"
          >
            {/* Gold gradient glow */}
            <div className="absolute -inset-px rounded-2xl bg-gradient-to-b from-gold-500/20 via-transparent to-gold-500/10 opacity-50 pointer-events-none" />

            {/* Content */}
            <div className="relative">
              {/* Header */}
              <div className="flex items-center justify-between p-6 pb-2">
                <div className="flex items-center gap-3">
                  <LogoIcon size="sm" variant="gold" />
                  <div>
                    <h2 className="text-xl font-bold text-white">
                      {mode === 'login' ? 'Welcome back' : 'Join Dirmegle'}
                    </h2>
                    <p className="text-sm text-dark-400">
                      {mode === 'login'
                        ? 'Sign in to your account'
                        : 'Create your free account'}
                    </p>
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={onClose}
                  className="p-2 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-800 transition-colors"
                >
                  <X size={20} />
                </motion.button>
              </div>

              {/* Form */}
              <div className="p-6 pt-4">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <AnimatePresence mode="wait">
                    {mode === 'register' && (
                      <motion.div
                        key="username"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        <Input
                          label="Username"
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Choose a username"
                          leftIcon={<User size={18} />}
                          required
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <AnimatePresence mode="wait">
                    {mode === 'register' && (
                      <motion.div
                        key="sex-country"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="space-y-4"
                      >
                        {/* Sex selector */}
                        <div>
                          <label className="block text-sm font-medium text-dark-300 mb-1.5">
                            Sex <span className="text-rose-400">*</span>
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

                        {/* Country selector */}
                        <CountrySelector
                          label="Country"
                          required
                          value={countryCode}
                          onChange={(code, name) => { setCountryCode(code); setCountry(name) }}
                          placeholder="Select your country"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <Input
                    label="Email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    leftIcon={<Mail size={18} />}
                    required
                  />

                  <Input
                    label="Password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    leftIcon={<Lock size={18} />}
                    required
                  />

                  <AnimatePresence mode="wait">
                    {mode === 'register' && (
                      <motion.div
                        key="confirm-password"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        <Input
                          label="Confirm Password"
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Confirm your password"
                          leftIcon={<Lock size={18} />}
                          required
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Error message */}
                  <AnimatePresence>
                    {(error || localError) && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm"
                      >
                        {localError || error}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <Button
                    type="submit"
                    fullWidth
                    size="lg"
                    loading={isLoading}
                    className="bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 hover:from-gold-400 hover:via-gold-300 hover:to-gold-400 text-dark-950 font-bold shadow-glow-gold"
                  >
                    {mode === 'login' ? 'Sign In' : 'Create Account'}
                  </Button>
                </form>

                {/* Divider — only when there is actually something below it */}
                {anySocial && (
                  <div className="flex items-center gap-4 my-6">
                    <div className="flex-1 h-px bg-dark-700" />
                    <span className="text-dark-500 text-sm">or continue with</span>
                    <div className="flex-1 h-px bg-dark-700" />
                  </div>
                )}

                {/* Social login. The column count follows the number of usable
                    providers so a single button fills its row instead of
                    leaving a dead half-cell beside it. */}
                {anySocial && (
                <div
                  className={cn(
                    'grid gap-3',
                    providers.google && providers.github ? 'grid-cols-2' : 'grid-cols-1'
                  )}
                >
                  {providers.google && (
                  <Button
                    variant="secondary"
                    size="md"
                    className="!bg-dark-800"
                    onClick={() => {
                      window.location.href = apiUrl(`/auth/google`)
                    }}
                  >
                    <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                      <path
                        fill="currentColor"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="currentColor"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    Google
                  </Button>
                  )}
                  {providers.github && (
                  <Button
                    variant="secondary"
                    size="md"
                    className="!bg-dark-800"
                    onClick={() => {
                      window.location.href = apiUrl(`/auth/github`)
                    }}
                  >
                    <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                    </svg>
                    GitHub
                  </Button>
                  )}
                </div>
                )}

                {/* Toggle mode */}
                <p className="text-center mt-6 text-dark-400 text-sm">
                  {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
                  <button
                    type="button"
                    onClick={toggleMode}
                    className="text-gold-400 hover:text-gold-300 font-medium transition-colors"
                  >
                    {mode === 'login' ? 'Sign up' : 'Sign in'}
                  </button>
                </p>

                {/* Value proposition for register mode */}
                <AnimatePresence>
                  {mode === 'register' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-4 p-3 rounded-xl bg-gold-500/5 border border-gold-500/15"
                    >
                      <div className="flex items-center gap-2 text-gold-300 text-xs">
                        <Sparkles size={14} className="flex-shrink-0" />
                        <span>Free accounts get smart matching, games, karma rewards, and more.</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )

  if (typeof window === 'undefined') return null
  return createPortal(modalContent, document.body)
}

export default AuthModal
