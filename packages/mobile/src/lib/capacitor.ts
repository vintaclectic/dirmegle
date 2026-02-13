import { Capacitor } from '@capacitor/core';
import { Camera } from '@capacitor/camera';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { StatusBar } from '@capacitor/status-bar';

/**
 * Initialize Capacitor plugins
 */
export async function initializeApp(): Promise<void> {
  console.log('Platform:', Capacitor.getPlatform());
  console.log('Native:', Capacitor.isNativePlatform());

  if (Capacitor.isNativePlatform()) {
    await initializeNotifications();
    await initializeStatusBar();
  }
}

/**
 * Initialize push and local notifications
 */
async function initializeNotifications(): Promise<void> {
  try {
    // Request permissions
    const permission = await PushNotifications.requestPermissions();

    if (permission.receive === 'granted') {
      await PushNotifications.register();
      console.log('Push notifications registered');
    }

    // Local notifications permission
    await LocalNotifications.requestPermissions();

    // Listen for push notifications
    PushNotifications.addListener('registration', (token) => {
      console.log('Push registration success, token:', token.value);
      // TODO: Send token to backend
    });

    PushNotifications.addListener('registrationError', (error) => {
      console.error('Push registration error:', error);
    });

    PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.log('Push notification received:', notification);
      vibrate('medium');
    });

    PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
      console.log('Push notification action:', notification);
    });
  } catch (error) {
    console.error('Failed to initialize notifications:', error);
  }
}

/**
 * Initialize status bar
 */
async function initializeStatusBar(): Promise<void> {
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
  } catch (error) {
    console.error('Failed to initialize status bar:', error);
  }
}

/**
 * Vibrate device
 */
export async function vibrate(style: 'light' | 'medium' | 'heavy' = 'medium'): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    const styleMap = {
      light: ImpactStyle.Light,
      medium: ImpactStyle.Medium,
      heavy: ImpactStyle.Heavy,
    };
    await Haptics.impact({ style: styleMap[style] });
  } catch (error) {
    console.error('Vibration failed:', error);
  }
}

/**
 * Take a photo with the camera
 */
export async function takePhoto(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) {
    console.warn('Camera not available on web');
    return null;
  }

  try {
    const image = await Camera.getPhoto({
      quality: 90,
      allowEditing: true,
      resultType: 'DataUrl',
      source: 'prompt', // Show prompt to choose camera or gallery
    });

    return image.dataUrl || null;
  } catch (error) {
    console.error('Failed to take photo:', error);
    return null;
  }
}

/**
 * Show local notification
 */
export async function showNotification(title: string, body: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          title,
          body,
          id: Date.now(),
          schedule: { at: new Date(Date.now() + 100) },
          sound: 'default',
          smallIcon: 'ic_stat_icon',
        },
      ],
    });
  } catch (error) {
    console.error('Failed to show notification:', error);
  }
}

/**
 * Check if running on native platform
 */
export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Get platform name
 */
export function getPlatform(): string {
  return Capacitor.getPlatform();
}
