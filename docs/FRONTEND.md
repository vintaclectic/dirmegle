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
│   ├── ui/           # Base UI components
│   ├── lobby/        # Lobby page components
│   ├── match/        # Match page components
│   ├── notifications/ # Notification components
│   ├── effects/      # Animation effects
│   └── legal/        # Legal modals
├── pages/            # Route pages
├── stores/           # Zustand stores
├── hooks/            # Custom hooks
├── lib/              # Utilities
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

## Components

### UI Components
- `Button` - Primary button component
- `Card` - Container card with variants
- `Avatar` - User avatar with tier badge
- `Badge` - Tier and status badges
- `Input` - Form input fields
- `Modal` - Modal dialog
- `Logo` - Brand logo variants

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
  endCall
} = useWebRTC();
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
