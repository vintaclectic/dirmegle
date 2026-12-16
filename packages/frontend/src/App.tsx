import { useState, useEffect, lazy, Suspense } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Landing } from '@/pages/Landing'
import { AgeVerificationModal } from '@/components/legal/AgeVerificationModal'
import { NotificationToastContainer } from '@/components/notifications'
import { AuthModal, GlobalAuthBanner, useAuthModal } from '@/components/auth'
import { useThemeStore } from '@/stores/themeStore'
import { SEO } from '@/components/SEO'
import { useLandingTracker } from '@/hooks/useGrowth'

// Lazy load all pages except Landing for faster initial load
const Auth = lazy(() => import('@/pages/Auth').then(m => ({ default: m.Auth })))
const AuthCallback = lazy(() => import('@/pages/AuthCallback').then(m => ({ default: m.AuthCallback })))
const Lobby = lazy(() => import('@/pages/Lobby').then(m => ({ default: m.Lobby })))
const Match = lazy(() => import('@/pages/Match').then(m => ({ default: m.Match })))
const Profile = lazy(() => import('@/pages/Profile').then(m => ({ default: m.Profile })))
const EditProfile = lazy(() => import('@/pages/EditProfile').then(m => ({ default: m.EditProfile })))
const Tutorial = lazy(() => import('@/pages/Tutorial').then(m => ({ default: m.Tutorial })))
const Terms = lazy(() => import('@/pages/Terms').then(m => ({ default: m.Terms })))
const Privacy = lazy(() => import('@/pages/Privacy').then(m => ({ default: m.Privacy })))
const Guidelines = lazy(() => import('@/pages/Guidelines').then(m => ({ default: m.Guidelines })))
const Pricing = lazy(() => import('@/pages/Pricing').then(m => ({ default: m.Pricing })))
/**
 * The owner growth dashboard. Lazy like everything else, which matters more
 * here than elsewhere: it is opened by exactly one person and must contribute
 * nothing to the bundle every other visitor downloads.
 */
const Moderation = lazy(() => import('@/pages/Moderation').then(m => ({ default: m.Moderation })))
const Growth = lazy(() => import('@/pages/Growth').then(m => ({ default: m.Growth })))

// Simple loading fallback
function PageLoader() {
  return (
    <div className="min-h-screen bg-dark-950 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-gold-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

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
  const { applyColors } = useThemeStore()

  /**
   * Acquisition tracking. Mounted at the root so it fires exactly once per
   * session regardless of which page the visitor landed on — a referral link
   * that lands on /pricing must still be attributed.
   */
  useLandingTracker()

  // Check age verification on mount
  useEffect(() => {
    const verified = localStorage.getItem('dirmegle-age-verified') === 'true'
    setIsAgeVerified(verified)
  }, [])

  // Apply saved theme colors on mount
  useEffect(() => {
    applyColors()
  }, [applyColors])

  // Show age verification modal for non-legal pages
  const isLegalPage = ['/terms', '/privacy', '/guidelines'].includes(location.pathname)
  const showAgeModal = !isAgeVerified && !isLegalPage && isAgeVerified !== null

  // Pages that handle their own auth UI (Landing has its own nav with Sign In, Auth is the auth page itself)
  const pagesWithOwnAuth = ['/', '/auth', '/auth/callback', '/moderation']
  const showGlobalAuthBanner = !pagesWithOwnAuth.includes(location.pathname)

  // Global auth modal state
  const { isOpen: isAuthModalOpen, mode: authModalMode, close: closeAuthModal } = useAuthModal()

  return (
    <>
      {/* Global Toast Notifications */}
      <NotificationToastContainer />

      {/* Global Auth Modal - accessible from any page */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={closeAuthModal}
        initialMode={authModalMode}
      />

      {showAgeModal && (
        <AgeVerificationModal
          onVerified={() => setIsAgeVerified(true)}
          onDenied={() => {
            window.location.href = 'https://www.google.com'
          }}
        />
      )}

      {/* Global auth banner for unauthenticated users on non-landing pages */}
      {showGlobalAuthBanner && <GlobalAuthBanner />}

      <Suspense fallback={<PageLoader />}>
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
            <Route
              path="/pricing"
              element={
                <AnimatedPage>
                  <Pricing />
                </AnimatedPage>
              }
            />
            {/* Owner-only growth dashboard. Gated by the owner token at the API
                layer — the route itself is public because a hidden URL is not a
                security boundary and pretending otherwise invites the mistake
                of relying on it. */}
            <Route
              path="/growth"
              element={
                <AnimatedPage>
                  <Growth />
                </AnimatedPage>
              }
            />
            <Route
              path="/moderation"
              element={
                <AnimatedPage>
                  <Moderation />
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
      </Suspense>
    </>
  )
}

function NotFound() {
  return (
    <div className="min-h-screen bg-dark-950 flex items-center justify-center">
      <SEO
        title="Page Not Found"
        description="The page you're looking for doesn't exist. Head back to Dirmegle to start random video chatting with strangers."
        noindex
      />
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
