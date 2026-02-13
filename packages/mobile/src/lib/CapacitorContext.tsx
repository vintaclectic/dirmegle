import { createContext, useContext, ReactNode } from 'react'
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { LocalNotifications } from '@capacitor/local-notifications'
import { PushNotifications } from '@capacitor/push-notifications'

interface CapacitorContextType {
  isNative: boolean
  platform: string

  // Haptics
  vibrate: (style?: 'light' | 'medium' | 'heavy') => Promise<void>

  // Camera
  takePhoto: () => Promise<string | null>
  pickImage: () => Promise<string | null>

  // Notifications
  showLocalNotification: (title: string, body: string) => Promise<void>
  requestPushPermission: () => Promise<boolean>
}

const CapacitorContext = createContext<CapacitorContextType | null>(null)

export function CapacitorProvider({ children }: { children: ReactNode }) {
  const isNative = Capacitor.isNativePlatform()
  const platform = Capacitor.getPlatform()

  const vibrate = async (style: 'light' | 'medium' | 'heavy' = 'medium') => {
    if (!isNative) return

    try {
      const styleMap = {
        light: ImpactStyle.Light,
        medium: ImpactStyle.Medium,
        heavy: ImpactStyle.Heavy,
      }
      await Haptics.impact({ style: styleMap[style] })
    } catch (error) {
      console.error('Haptics failed:', error)
    }
  }

  const takePhoto = async (): Promise<string | null> => {
    try {
      const image = await Camera.getPhoto({
        quality: 90,
        allowEditing: true,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
      })
      return image.dataUrl || null
    } catch (error) {
      console.error('Camera failed:', error)
      return null
    }
  }

  const pickImage = async (): Promise<string | null> => {
    try {
      const image = await Camera.getPhoto({
        quality: 90,
        allowEditing: true,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Photos,
      })
      return image.dataUrl || null
    } catch (error) {
      console.error('Photo picker failed:', error)
      return null
    }
  }

  const showLocalNotification = async (title: string, body: string) => {
    if (!isNative) return

    try {
      await LocalNotifications.schedule({
        notifications: [{
          title,
          body,
          id: Date.now(),
          schedule: { at: new Date(Date.now() + 100) },
          sound: 'default',
        }],
      })
    } catch (error) {
      console.error('Notification failed:', error)
    }
  }

  const requestPushPermission = async (): Promise<boolean> => {
    if (!isNative) return false

    try {
      const permission = await PushNotifications.requestPermissions()
      if (permission.receive === 'granted') {
        await PushNotifications.register()
        return true
      }
      return false
    } catch (error) {
      console.error('Push permission failed:', error)
      return false
    }
  }

  const value: CapacitorContextType = {
    isNative,
    platform,
    vibrate,
    takePhoto,
    pickImage,
    showLocalNotification,
    requestPushPermission,
  }

  return (
    <CapacitorContext.Provider value={value}>
      {children}
    </CapacitorContext.Provider>
  )
}

export function useCapacitor() {
  const context = useContext(CapacitorContext)
  if (!context) {
    // Return a no-op implementation for non-mobile (web/desktop)
    return {
      isNative: false,
      platform: 'web',
      vibrate: async () => {},
      takePhoto: async () => null,
      pickImage: async () => null,
      showLocalNotification: async () => {},
      requestPushPermission: async () => false,
    }
  }
  return context
}

export default CapacitorContext
