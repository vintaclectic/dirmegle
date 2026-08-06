# Dirmegle

**Next-Generation Social Discovery Platform**

*You never know who's next.*

### ▶ Try it live: **https://dirmegle.com**

Open, sign up, hit start — you get matched. Even if you're the only person
online: **you never wait alone.** When the queue is empty, an AI host bot is
summoned to meet you, so the room is never dead. See
[Never-wait-alone](#never-wait-alone) for how that works.

*(`https://dirmegle.vintaclectic.com` serves the same app as a secondary
origin. Both are live; the apex is the canonical address.)*

---

## Overview

Dirmegle is a modern, feature-rich social discovery platform that reimagines random video chat for the 2025 era. Built with cutting-edge technologies, it offers smart matchmaking, gamification, end-to-end encryption, and a safe community experience.

## Features

- **Smart Matchmaking** - Interest-based and vibe-based matching (Solo, Duo, Trio, Party modes)
- **WebRTC Video Chat** - High-quality P2P video and audio communication
- **End-to-End Encryption** - DTS||PES security system with Curve25519 ECDH, XSalsa20-Poly1305, and forward secrecy
- **Privacy Controls** - TURN relay mode, ICE candidate filtering, anonymous mode
- **Karma & XP System** - Progression tiers from Bronze to Legend with unlockable rewards
- **Blind Signature Karma** - Anonymous, unlinkable token-based karma with double-spend prevention
- **Mini-Games** - Trivia, Would You Rather, Truth or Dare, and more
- **Real-time Chat** - Socket.IO powered messaging with E2EE and reactions
- **Screen Sharing** - Share your screen during video calls
- **Appearance Themes** - Customizable UI themes with dark mode
- **Safety First** - 18+ verification, community guidelines, and reporting system
- **Cross-Platform** - Web, Mobile (Capacitor), Desktop (Electron), Browser Extension
- **SEO Optimized** - Structured data (JSON-LD), dynamic meta tags, sitemap, robots.txt, noscript fallback

## Tech Stack

### Backend
- **Fastify** - High-performance API server
- **Socket.IO** - Real-time bidirectional communication
- **BullMQ** - Background job processing
- **Redis** - Caching, pub/sub, matchmaking queues
- **SQLite** - Database (better-sqlite3)
- **PM2** - Process management

### Frontend
- **React 18** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **Framer Motion** - Animations
- **Zustand** - State management (with persist middleware)
- **libsodium-wrappers** - NaCl cryptography (E2EE)
- **react-helmet-async** - Per-route dynamic meta tags and structured data

### Security (DTS||PES)
- **libsodium** - Curve25519 ECDH, XSalsa20-Poly1305
- **Double Ratchet** - Forward secrecy for chat messages
- **Blind Signatures** - Anonymous karma token issuance/redemption
- **TURN Relay** - IP anonymization via relay-only mode
- **ICE Filtering** - Block host/srflx candidates to prevent IP leaks

## Project Structure

```
packages/
├── shared/      # Shared types, utils, game engine
├── api/         # REST API server (port 4500)
├── signaling/   # WebRTC signaling server (port 4501)
├── frontend/    # React SPA (port 4502)
├── workers/     # Background job workers
├── testbot/     # Charactoid AI bot system (matchmaking bots)
├── mobile/      # Capacitor mobile app (Android/iOS)
├── desktop/     # Electron desktop app
└── extension/   # Browser extension
```

## Getting Started

### Prerequisites

- Node.js 18+
- Redis server
- PM2 (optional, for production)

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/dirmegle.git
cd dirmegle

# Install dependencies
npm install

# Build all packages
npm run build

# Start development servers
npm run dev
```

### Production Deployment

```bash
# Build for production
npm run build

# Start with PM2
pm2 start ecosystem.config.cjs

# Save PM2 configuration
pm2 save

# Enable auto-start on system boot
pm2 startup
```

## Environment Variables

Create `.env` files in each package as needed:

### API (`packages/api/.env`)
```env
PORT=4500
JWT_SECRET=your-secret-key
NODE_ENV=production
REDIS_HOST=localhost
REDIS_PORT=6379
```

### Signaling (`packages/signaling/.env`)
```env
PORT=4501
REDIS_HOST=localhost
REDIS_PORT=6379
```

### Frontend (`packages/frontend/.env`)
```env
VITE_API_URL=http://localhost:4500
VITE_SOCKET_URL=http://localhost:4501
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout

### Users
- `GET /api/users/me` - Get current user profile
- `PATCH /api/users/me` - Update profile
- `GET /api/users/:id` - Get user by ID

### Karma
- `GET /api/karma/transactions` - Get karma history
- `GET /api/karma/leaderboard` - Get leaderboard
- `GET /api/karma/tier-info` - Get tier information

### Blind Karma (DTS||PES Phase 4)
- `GET /api/karma/blind/public-key` - Get server signing key
- `POST /api/karma/blind/issue` - Issue blind-signed token
- `POST /api/karma/blind/redeem` - Redeem token for XP
- `GET /api/karma/blind/balance` - Get blind karma balance

## WebSocket Events

### Client -> Server
- `matchmaking:join` - Join matchmaking queue
- `matchmaking:cancel` - Leave queue
- `match:ready` - Signal ready state
- `match:skip` - Skip current match
- `game:start` - Start a mini-game
- `chat:message` - Send chat message (supports `encrypted`, `nonce`, `counter` fields)

### Server -> Client
- `matchmaking:found` - Match found notification
- `match:joined` - Successfully joined match
- `match:ended` - Match ended summary
- `xp:earned` - XP gain notification

## Never-wait-alone

The hardest problem for any random-chat product is the **cold start**: the first
users arrive, find an empty queue, wait, and leave — which guarantees the queue
stays empty. Dirmegle solves it structurally.

`packages/testbot` runs a `HostBotSupervisor` (pm2 process `dirmegle-hostbots`,
`BOT_MODE=host`) that polls the signaling server's `/health` for per-mode queue
depth and reconciles desired-vs-actual host count every tick:

- A human waits in a given mode for longer than **`HOST_GRACE_MS`** (default
  `6000`) → a host bot is summoned **into that specific queue**.
- Hosts top a queue up to the mode's real match size (`solo` 2, `duo` 4,
  `trio` 6, `party` 8) — not merely to an even number, which would strand
  everyone.
- Bots **never summon for other bots** — the supervisor counts humans only, or
  it would escalate infinitely keeping its own bots company.
- Hosts retire once surplus, with a minimum lifetime (`HOST_MIN_LIFETIME_MS`,
  default 60s) so nobody is yanked mid-conversation, plus hysteresis
  (`HOST_RETIRE_AFTER_MS`) to stop flapping.
- `HOST_MAX` (default 8) caps concurrent hosts, bounding CPU and inference cost.

The result: **a logged-in user who hits start always gets connected to
somebody** — a real person when one is available, an AI host when the queue is
cold. Demand-driven, so bots cost nothing when real users are pairing normally.

Tunables: `HOST_TICK_MS`, `HOST_GRACE_MS`, `HOST_MAX`, `HOST_MIN_LIFETIME_MS`,
`HOST_RETIRE_AFTER_MS`.

## Documentation

- [Going live](docs/GOING-LIVE.md) - Public URL, DNS, TURN, and billing status
- [Architecture](docs/ARCHITECTURE.md) - System design and data flow
- [Security](docs/SECURITY.md) - DTS||PES encryption system
- [API Reference](docs/API.md) - REST endpoint documentation
- [Frontend](docs/FRONTEND.md) - React components, state management, and SEO
- [WebSocket](docs/WEBSOCKET.md) - Real-time event reference
- [Database](docs/DATABASE.md) - Schema and configuration
- [Gamification](docs/GAMIFICATION.md) - Karma, tiers, and achievements
- [Authentication](docs/AUTHENTICATION.md) - Auth flows and JWT
- [Notifications](docs/NOTIFICATIONS.md) - Notification system
- [Deployment](docs/DEPLOYMENT.md) - PM2, Docker, nginx, and SEO infrastructure

## Legal

- [Terms of Service](/terms)
- [Privacy Policy](/privacy)
- [Community Guidelines](/guidelines)

## Contributing

Contributions are welcome! Please read our contributing guidelines before submitting PRs.

## License

This project is proprietary software. All rights reserved.

---

**Built with love in 2025**
