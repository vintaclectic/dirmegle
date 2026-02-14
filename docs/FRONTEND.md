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
| react-helmet-async | Dynamic per-route meta tags & structured data |

## Project Structure

```
packages/frontend/src/
├── components/
│   ├── SEO.tsx       # SEO component with structured data generators (JSON-LD)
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
| `/` | Landing | Homepage | SEO: dynamic meta, 5 JSON-LD schemas |
| `/auth` | Auth | Login/Register | noindex |
| `/auth/callback` | AuthCallback | OAuth callback | noindex |
| `/lobby` | Lobby | Main lobby | noindex (authenticated) |
| `/match` | Match | Video chat | noindex (authenticated) |
| `/profile` | Profile | User profile | noindex (authenticated) |
| `/profile/edit` | EditProfile | Edit profile | noindex (authenticated) |
| `/tutorial` | Tutorial | Onboarding | SEO: HowTo, FAQ, breadcrumb schemas |
| `/guidelines` | Guidelines | Community rules | SEO: breadcrumb schema |
| `/privacy` | Privacy | Privacy policy | SEO: breadcrumb schema |
| `/terms` | Terms | Terms of service | SEO: breadcrumb schema |

## SEO & Meta Tags

### Overview

The frontend uses `react-helmet-async` with a `HelmetProvider` wrapping the app in `main.tsx`. Each public page includes a `<SEO>` component that sets per-route meta tags and structured data.

### SEO Component (`src/components/SEO.tsx`)

```tsx
import { SEO, getBreadcrumbSchema, getFAQSchema } from '@/components/SEO'

// In any page component:
<SEO
  title="Page Title"
  description="Page description for search engines"
  canonicalUrl="/page-path"
  keywords="keyword1, keyword2"
  jsonLd={getBreadcrumbSchema([
    { name: 'Home', url: '/' },
    { name: 'Current Page', url: '/page-path' },
  ])}
/>
```

### SEO Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `title` | `string` | Site default | Page title (appended with ` \| Dirmegle`) |
| `description` | `string` | Site default | Meta description |
| `keywords` | `string` | Site default | Meta keywords |
| `canonicalUrl` | `string` | - | Canonical URL path (prepended with site URL) |
| `ogType` | `string` | `'website'` | OpenGraph type |
| `ogImage` | `string` | Splash image | OpenGraph image URL |
| `ogImageAlt` | `string` | Default alt | Image alt text |
| `noindex` | `boolean` | `false` | Prevent search engine indexing |
| `jsonLd` | `object \| object[]` | - | JSON-LD structured data |

### Structured Data Generators

| Function | Schema Type | Purpose |
|----------|-------------|---------|
| `getOrganizationSchema()` | Organization | Google Knowledge Graph |
| `getWebSiteSchema()` | WebSite | Sitelinks search box |
| `getWebApplicationSchema()` | WebApplication | App display with ratings |
| `getSoftwareApplicationSchema()` | SoftwareApplication | App store display |
| `getFAQSchema(faqs)` | FAQPage | "People Also Ask" boxes |
| `getBreadcrumbSchema(items)` | BreadcrumbList | Breadcrumb navigation |
| `getHowToSchema()` | HowTo | Step-by-step snippets |

### Static SEO Files (`public/`)

| File | Purpose |
|------|---------|
| `robots.txt` | Crawler directives - allows public pages, blocks authenticated routes |
| `sitemap.xml` | XML sitemap with all public URLs, priorities, and image sitemaps |
| `manifest.json` | PWA manifest with SEO-optimized description and shortcuts |

### Noscript Fallback

The `index.html` includes a `<noscript>` block with full crawlable HTML content (headings, feature lists, internal links) so search engines that don't execute JavaScript still index rich content.

### JSON-LD in index.html

Six structured data schemas are embedded directly in `index.html`:
1. **Organization** - Brand info for Knowledge Graph
2. **WebSite** - Site name, search action for sitelinks
3. **WebApplication** - App category, features, aggregate rating (4.9/5)
4. **SoftwareApplication** - App store-like listing
5. **FAQPage** - 8 questions targeting "People Also Ask"
6. **HowTo** - Step-by-step guide for video chatting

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
