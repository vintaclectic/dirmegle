# Dirmegle Frontend Documentation

## Overview

The frontend is a React 18 single-page application built with TypeScript, Vite, and Tailwind CSS.

## Tech Stack

| Technology | Purpose |
|------------|---------|
| React 18 | UI Framework |
| TypeScript | Type Safety |
| Vite | Build Tool |
| Tailwind CSS | Styling |
| Framer Motion | Animations |
| Zustand | State Management |
| Socket.IO Client | Real-time Communication |
| Lucide React | Icons |

## Project Structure

```
packages/frontend/src/
├── components/
│   ├── ui/           # Base UI components (Button, Card, Avatar, Badge, etc.)
│   ├── auth/         # Auth flow components
│   ├── lobby/        # Lobby page components (MatchmakingStatus, OnlineUsersCounter)
│   ├── match/        # Match page components (ChatPanel, GameOverlay, MatchControls,
│   │                 #   KarmaPopup, PrivacyShieldIndicator, ReportModal, DraggablePanel)
│   ├── notifications/ # Notification components (NotificationToast, NotificationDropdown)
│   ├── effects/      # Animation effects
│   └── legal/        # Legal modals
├── pages/            # Route pages
├── stores/           # Zustand stores (auth, user, match, notification, socket, privacy, theme)
├── hooks/            # Custom hooks (useMatchmaking, useWebRTC, useChatEncryption,
│                     #   useKarmaRedemption, useGames, useSocket)
├── lib/              # Utilities (utils, crypto, chatCrypto, blindSignature)
└── styles/           # CSS/Tailwind
```

## State Management (Zustand)

### Auth Store
```typescript
interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (credentials) => Promise<void>;
  logout: () => void;
}
```

### User Store
```typescript
interface UserState {
  karma: number;
  level: number;
  xp: number;
  tier: TierType;
  stats: UserStats;
  achievements: Achievement[];
  settings: UserSettings;
}
```

### Match Store
```typescript
interface MatchState {
  matchId: string | null;
  mode: MatchMode;
  status: MatchStatus;
  participants: Participant[];
  messages: ChatMessage[];
}
```

### Notification Store
```typescript
interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}
```

### Privacy Store (DTS||PES Phase 5)
```typescript
interface PrivacyState {
  relayOnlyMode: boolean;       // Force TURN relay for IP anonymity
  blockWebRTCIPLeak: boolean;   // Filter host/srflx ICE candidates
  encryptSignaling: boolean;    // E2EE for WebRTC signaling
  encryptChat: boolean;         // E2EE for text chat
  anonymousMode: boolean;       // Anonymous handle
  privacyLevel: 'standard' | 'enhanced' | 'maximum'; // Computed
}
```

### Theme Store
```typescript
interface ThemeState {
  theme: 'dark' | 'midnight' | 'amoled';
  setTheme: (theme: string) => void;
}
```

## Components

### UI Components
- `Button` - Primary button component
- `Card` - Container card with variants
- `Avatar` - User avatar with tier badge
- `Badge` - Tier and status badges
- `Input` - Form input fields
- `Modal` - Modal dialog
- `Logo` - Brand logo variants
- `DraggablePanel` - Draggable/resizable panel wrapper

### Match Components
- `ChatPanel` - Chat with E2EE indicators (shield banner, per-message lock icon)
- `GameOverlay` - Draggable mini-game modal
- `MatchControls` - Call controls (mute, camera, screen share, skip, end)
- `KarmaPopup` - XP gain animation overlay
- `PrivacyShieldIndicator` - Shield icon showing privacy level (green/yellow/gray)
- `ReportModal` - User reporting dialog

### Settings Components
- `AppearanceModal` - Theme and display settings
- `PrivacySettingsModal` - DTS||PES privacy controls (relay mode, encryption, anonymous mode)

### Notification Components
- `NotificationDropdown` - Bell icon dropdown
- `NotificationItem` - Individual notification
- `NotificationToast` - Real-time toast alerts

## Hooks

### useMatchmaking
```typescript
const {
  isQueuing,
  queueStatus,
  error,
  joinQueue,
  leaveQueue
} = useMatchmaking();
```

### useWebRTC
```typescript
const {
  localStream,
  remoteStreams,
  connectionState,
  startCall,
  endCall,
  sendMessage,        // Send data channel message
  startScreenShare,   // Start screen sharing
  stopScreenShare,    // Stop screen sharing
} = useWebRTC({
  onDataMessage: (msg) => {},  // External handler for data channel messages
});
```

Includes DTS||PES Phase 5 integration:
- `buildRTCConfig(relayOnly)` - Dynamic RTCConfiguration with optional relay-only mode
- `shouldSendCandidate(candidate)` - ICE candidate filtering (blocks host/srflx when enabled)
- Reads `relayOnlyMode` and `blockWebRTCIPLeak` from `usePrivacyStore`

### useChatEncryption (DTS||PES Phase 3)
```typescript
const {
  e2eeActive,           // Whether E2EE is established
  keyExchangePending,   // Key exchange in progress
  initiateKeyExchange,  // Start DH key exchange via data channel
  encryptMessage,       // Encrypt plaintext -> { encrypted, nonce, counter, content }
  decryptMessage,       // Decrypt ciphertext -> plaintext
  destroySession,       // Wipe crypto state
} = useChatEncryption();
```

### useKarmaRedemption (DTS||PES Phase 4)
```typescript
const {
  redeemAllTokens,    // Redeem all stored blind karma tokens
  getAvailableKarma,  // Get total available karma from stored tokens
  isRedeeming,        // Loading state
  error,              // Error message
} = useKarmaRedemption();
```

### useSocket
```typescript
const {
  socket,
  isConnected,
  connect,
  disconnect
} = useSocket();
```

## Pages

| Route | Component | Description |
|-------|-----------|-------------|
| `/` | Landing | Homepage |
| `/auth` | Auth | Login/Register |
| `/auth/callback` | AuthCallback | OAuth callback |
| `/lobby` | Lobby | Main lobby |
| `/match` | Match | Video chat |
| `/profile` | Profile | User profile |
| `/profile/edit` | EditProfile | Edit profile |
| `/tutorial` | Tutorial | Onboarding |
| `/guidelines` | Guidelines | Community rules |
| `/privacy` | Privacy | Privacy policy |
| `/terms` | Terms | Terms of service |

## Styling

### Theme Colors
```javascript
colors: {
  dark: {
    800: '#1a1a2e',
    900: '#16162a',
    950: '#0f0f1a'
  },
  gold: {
    300: '#fcd34d',
    400: '#fbbf24',
    500: '#eab308'
  },
  primary: {...},
  accent: {...}
}
```

### Glass Morphism
```css
.glass {
  background: rgba(26, 26, 46, 0.8);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(234, 179, 8, 0.1);
}
```

## Animations

Using Framer Motion for:
- Page transitions
- Modal animations
- Button interactions
- Loading states
- Particle effects
