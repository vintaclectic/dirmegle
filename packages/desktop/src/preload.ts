import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  // Notifications
  showNotification: (title: string, body: string) =>
    ipcRenderer.invoke('show-notification', { title, body }),

  // App info
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  getPlatform: () => ipcRenderer.invoke('get-platform'),
  getEnv: () => ipcRenderer.invoke('get-env'),

  // Window controls
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),

  // Check if running in Electron
  isElectron: true,
});

// Type declaration for the exposed API
declare global {
  interface Window {
    electronAPI: {
      showNotification: (title: string, body: string) => Promise<boolean>;
      getAppVersion: () => Promise<string>;
      getPlatform: () => Promise<string>;
      getEnv: () => Promise<{ API_URL: string; SOCKET_URL: string; isDev: boolean }>;
      minimize: () => void;
      maximize: () => void;
      close: () => void;
      isElectron: boolean;
    };
  }
}
