# Dirmegle

**Next-Generation Social Discovery Platform**

*You never know who's next.*

---

## Overview

Dirmegle is a modern, feature-rich social discovery platform that reimagines random video chat for the 2025 era. Built with cutting-edge technologies, it offers smart matchmaking, gamification, and a safe community experience.

## Features

- **Smart Matchmaking** - Interest-based and vibe-based matching (Solo, Duo, Trio, Party modes)
- **WebRTC Video Chat** - High-quality P2P video and audio communication
- **Karma & XP System** - Progression tiers from Bronze to Legend with unlockable rewards
- **Mini-Games** - Trivia, Would You Rather, Truth or Dare, and more
- **Real-time Chat** - Socket.IO powered messaging with reactions
- **Safety First** - 18+ verification, community guidelines, and reporting system

## Tech Stack

### Backend
- **Fastify** - High-performance API server
- **Socket.IO** - Real-time bidirectional communication
- **BullMQ** - Background job processing
- **Redis** - Caching and pub/sub
- **SQLite** - Database (better-sqlite3)
- **PM2** - Process management

### Frontend
- **React 18** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **Framer Motion** - Animations
- **Zustand** - State management

## Project Structure

```
packages/
├── shared/     # Shared types, utils, game engine
├── api/        # REST API server (port 4500)
├── signaling/  # WebRTC signaling server (port 4501)
├── workers/    # Background job workers
└── frontend/   # React SPA (port 4502)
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

## WebSocket Events

### Client → Server
- `matchmaking:join` - Join matchmaking queue
- `matchmaking:cancel` - Leave queue
- `match:ready` - Signal ready state
- `match:skip` - Skip current match
- `game:start` - Start a mini-game
- `chat:message` - Send chat message

### Server → Client
- `matchmaking:found` - Match found notification
- `match:joined` - Successfully joined match
- `match:ended` - Match ended summary
- `xp:earned` - XP gain notification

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
