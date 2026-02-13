import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { App as CapacitorApp } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'
import { Keyboard } from '@capacitor/keyboard'

// Import the ENTIRE frontend App - same UI, same components
import FrontendApp from '@/App'

// Import frontend styles
import '@/styles/globals.css'

// Mobile-specific style overrides
import '@mobile/styles/mobile-overrides.css'

// Capacitor context for native features
import { CapacitorProvider } from '@mobile/lib/CapacitorContext'

export function App() {
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    initializeMobileApp()
  }, [])

  const initializeMobileApp = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        // Set dark status bar
        await StatusBar.setStyle({ style: Style.Dark })
        await StatusBar.setBackgroundColor({ color: '#0a0a0f' })

        // Configure keyboard behavior
        Keyboard.setResizeMode({ mode: 'body' as any })
        Keyboard.setScroll({ isDisabled: false })
      }

      // Hide splash screen
      await SplashScreen.hide()
      setIsReady(true)
    } catch (error) {
      console.error('Failed to initialize mobile app:', error)
      setIsReady(true)
    }
  }

  // Handle Android back button
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    const listener = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (!canGoBack) {
        CapacitorApp.exitApp()
      } else {
        window.history.back()
      }
    })

    return () => {
      listener.remove()
    }
  }, [])

  // Handle app state changes (foreground/background)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    const listener = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      console.log('App state changed. Is active:', isActive)
    })

    return () => {
      listener.remove()
    }
  }, [])

  if (!isReady) {
    return (
      <div className="w-full h-screen bg-dark-950 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-gold-500 to-gold-600 flex items-center justify-center animate-pulse">
            <span className="text-2xl font-bold text-dark-950">D</span>
          </div>
          <div className="text-white font-semibold">Loading...</div>
        </div>
      </div>
    )
  }

  return (
    <CapacitorProvider>
      <FrontendApp />
    </CapacitorProvider>
  )
}

export default App
