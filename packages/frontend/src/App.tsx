import { useState, useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Landing } from '@/pages/Landing'
import { Auth } from '@/pages/Auth'
import { AuthCallback } from '@/pages/AuthCallback'
import { Lobby } from '@/pages/Lobby'
import { Match } from '@/pages/Match'
import { Profile } from '@/pages/Profile'
import { EditProfile } from '@/pages/EditProfile'
import { Tutorial } from '@/pages/Tutorial'
import { Terms } from '@/pages/Terms'
import { Privacy } from '@/pages/Privacy'
import { Guidelines } from '@/pages/Guidelines'
import { AgeVerificationModal } from '@/components/legal/AgeVerificationModal'
import { NotificationToastContainer } from '@/components/notifications'

// Page transition variants
const pageVariants = {
  initial: {
    opacity: 0,
    y: 8,
  },
  in: {
    opacity: 1,
    y: 0,
  },
  out: {
    opacity: 0,
    y: -8,
  },
}

const pageTransition = {
  type: 'tween',
  ease: 'anticipate',
  duration: 0.3,
}

function AnimatedPage({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial="initial"
      animate="in"
      exit="out"
      variants={pageVariants}
      transition={pageTransition}
      className="min-h-screen"
    >
      {children}
    </motion.div>
  )
}

function App() {
  const location = useLocation()
  const [isAgeVerified, setIsAgeVerified] = useState<boolean | null>(null)

  // Check age verification on mount
  useEffect(() => {
    const verified = localStorage.getItem('dirmegle-age-verified') === 'true'
    setIsAgeVerified(verified)
  }, [])

  // Show age verification modal for non-legal pages
  const isLegalPage = ['/terms', '/privacy', '/guidelines'].includes(location.pathname)
  const showAgeModal = !isAgeVerified && !isLegalPage && isAgeVerified !== null

  return (
    <>
      {/* Global Toast Notifications */}
      <NotificationToastContainer />

      {showAgeModal && (
        <AgeVerificationModal
          onVerified={() => setIsAgeVerified(true)}
          onDenied={() => {
            window.location.href = 'https://www.google.com'
          }}
        />
      )}
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
        <Route
          path="/"
          element={
            <AnimatedPage>
              <Landing />
            </AnimatedPage>
          }
        />
        <Route
          path="/auth"
          element={
            <AnimatedPage>
              <Auth />
            </AnimatedPage>
          }
        />
        <Route
          path="/auth/callback"
          element={
            <AnimatedPage>
              <AuthCallback />
            </AnimatedPage>
          }
        />
        <Route
          path="/lobby"
          element={
            <AnimatedPage>
              <Lobby />
            </AnimatedPage>
          }
        />
        <Route
          path="/match"
          element={
            <AnimatedPage>
              <Match />
            </AnimatedPage>
          }
        />
        <Route
          path="/profile"
          element={
            <AnimatedPage>
              <Profile />
            </AnimatedPage>
          }
        />
        <Route
          path="/profile/edit"
          element={
            <AnimatedPage>
              <EditProfile />
            </AnimatedPage>
          }
        />
        <Route
          path="/tutorial"
          element={
            <AnimatedPage>
              <Tutorial />
            </AnimatedPage>
          }
        />
        {/* Legal pages */}
        <Route
          path="/terms"
          element={
            <AnimatedPage>
              <Terms />
            </AnimatedPage>
          }
        />
        <Route
          path="/privacy"
          element={
            <AnimatedPage>
              <Privacy />
            </AnimatedPage>
          }
        />
        <Route
          path="/guidelines"
          element={
            <AnimatedPage>
              <Guidelines />
            </AnimatedPage>
          }
        />
        {/* 404 fallback */}
        <Route
          path="*"
          element={
            <AnimatedPage>
              <NotFound />
            </AnimatedPage>
          }
        />
      </Routes>
      </AnimatePresence>
    </>
  )
}

function NotFound() {
  return (
    <div className="min-h-screen bg-dark-950 flex items-center justify-center">
      <div className="text-center">
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-6xl font-bold text-white mb-4"
        >
          404
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-xl text-dark-400 mb-8"
        >
          Page not found
        </motion.p>
        <motion.a
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          href="/"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary-600 hover:bg-primary-500 text-white font-semibold transition-colors"
        >
          Go Home
        </motion.a>
      </div>
    </div>
  )
}

export default App
