import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Logo } from '@/components/ui/Logo'
import { useAuthStore } from '@/stores/authStore'

export function AuthCallback() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { setUser, setToken } = useAuthStore()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const token = searchParams.get('token')
    const userStr = searchParams.get('user')
    const errorParam = searchParams.get('error')

    if (errorParam) {
      setError(errorParam === 'oauth_failed' ? 'OAuth authentication failed' : errorParam)
      setTimeout(() => navigate('/auth'), 3000)
      return
    }

    if (!token || !userStr) {
      setError('Invalid OAuth response')
      setTimeout(() => navigate('/auth'), 3000)
      return
    }

    try {
      const userData = JSON.parse(userStr)

      // Set auth state
      setUser({
        id: userData.id,
        username: userData.username,
        email: userData.email,
        avatarUrl: userData.avatarUrl,
        tier: userData.tier || 'bronze',
        level: 1,
        xp: userData.karmaXP || 0,
        karma: userData.karmaXP || 0,
        createdAt: new Date().toISOString(),
      })
      setToken(token)

      // Redirect to lobby
      navigate('/lobby', { replace: true })
    } catch {
      setError('Failed to process OAuth response')
      setTimeout(() => navigate('/auth'), 3000)
    }
  }, [searchParams, navigate, setUser, setToken])

  return (
    <div className="min-h-screen bg-dark-950 flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <Logo size="lg" className="justify-center mb-8" />

        {error ? (
          <>
            <h2 className="text-2xl font-bold text-rose-400 mb-4">Authentication Error</h2>
            <p className="text-dark-400 mb-4">{error}</p>
            <p className="text-dark-500 text-sm">Redirecting to login...</p>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-white mb-4">Logging you in...</h2>
            <div className="flex justify-center">
              <motion.div
                className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full"
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
              />
            </div>
          </>
        )}
      </motion.div>
    </div>
  )
}

export default AuthCallback
