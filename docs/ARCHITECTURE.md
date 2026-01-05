# Dirmegle Architecture Documentation

## Overview

Dirmegle is a next-generation social discovery platform that connects users through video chat with gamification elements. The system is built as a monorepo containing multiple packages.

## System Architecture

```
                                    +------------------+
                                    |    Frontend      |
                                    |   React SPA      |
                                    |   (Port 4502)    |
                                    +--------+---------+
                                             |
                    +------------------------+------------------------+
                    |                        |                        |
                    v                        v                        v
          +-----------------+      +------------------+      +------------------+
          |   REST API      |      |   Signaling      |      |    Workers       |
          |   Fastify       |      |   Socket.IO      |      |    BullMQ        |
          |   (Port 4500)   |      |   (Port 4501)    |      |                  |
          +--------+--------+      +--------+---------+      +--------+---------+
                   |                        |                         |
                   v                        v                         v
          +------------------------------------------------------------------+
          |                           Redis                                   |
          |              (Sessions, Queues, Room State, Pub/Sub)              |
          +------------------------------------------------------------------+
                   |
                   v
          +------------------+
          |     SQLite       |
          |   (Persistent)   |
          +------------------+
```

## Package Structure

| Package | Description | Port |
|---------|-------------|------|
| `/packages/api` | REST API Server (Fastify) | 4500 |
| `/packages/signaling` | WebRTC Signaling (Socket.IO) | 4501 |
| `/packages/frontend` | React SPA | 4502 |
| `/packages/workers` | Background Jobs (BullMQ) | - |
| `/packages/shared` | Shared Types & Utils | - |

## Tech Stack

### Backend
- Fastify 4.x - High-performance API server
- Socket.IO - Real-time bidirectional communication
- BullMQ - Background job processing
- Redis - Caching and pub/sub
- SQLite - Database (better-sqlite3)
- PM2 - Process management

### Frontend
- React 18 - UI framework
- TypeScript - Type safety
- Vite - Build tool
- Tailwind CSS - Styling
- Framer Motion - Animations
- Zustand - State management

## Data Flow

### Authentication Flow
```
Frontend -> API (/api/auth/login) -> SQLite -> JWT Token -> Session Created
```

### Matchmaking Flow
```
Frontend -> Signaling (matchmaking:join) -> Redis Queue -> Match Created
```

### WebRTC Connection Flow
```
User A <-> Signaling Server <-> User B
  |                                |
  +========= P2P Video ============+
```

## Security Architecture

1. **JWT Tokens** - 7-day expiry, HS256 algorithm
2. **Session Storage** - Database-backed sessions
3. **Rate Limiting** - Per-user or per-IP limits
4. **CORS** - Restricted to frontend origin
5. **Password Hashing** - SHA-256 + salt with timing-safe comparison
