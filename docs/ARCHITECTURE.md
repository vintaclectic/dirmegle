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

### Security Layer (DTS||PES)

```
         +-------------------------------------------------------+
         |                    DTS||PES                            |
         |                                                       |
         |  Phase 2: E2EE Signaling (Curve25519 + XSalsa20)     |
         |  Phase 3: E2EE Chat (Double Ratchet + forward secrecy)|
         |  Phase 4: Blind Signature Karma (unlinkable tokens)   |
         |  Phase 5: TURN Relay + ICE Filtering (IP anonymity)   |
         +-------------------------------------------------------+
                          |                    |
                  Frontend (client-side)   API (server-side)
                  crypto.ts, chatCrypto.ts  karma-blind.ts
                  privacyStore.ts           blind_karma_tokens table
```

## Package Structure

| Package | Description | Port |
|---------|-------------|------|
| `/packages/api` | REST API Server (Fastify) | 4500 |
| `/packages/signaling` | WebRTC Signaling (Socket.IO) | 4501 |
| `/packages/frontend` | React SPA | 4502 |
| `/packages/workers` | Background Jobs (BullMQ) | - |
| `/packages/shared` | Shared Types & Utils | - |
| `/packages/mobile` | Capacitor Mobile App (Android/iOS) | 5174 (dev) |
| `/packages/testbot` | Charactoid Bot System (AI matchmaking bots) | - |
| `/packages/desktop` | Electron Desktop App | - |
| `/packages/extension` | Browser Extension | - |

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
- Zustand - State management (with persist middleware)
- libsodium-wrappers - NaCl cryptography for E2EE

### Mobile
- Capacitor 6.2.0 - Native bridge wrapping the frontend
- Android Studio - Android builds
- Shared codebase with `@` alias pointing to frontend/src

## Data Flow

### Authentication Flow
```
Frontend -> API (/api/auth/login) -> SQLite -> JWT Token -> Session Created
```

### Matchmaking Flow
```
Frontend -> Signaling (matchmaking:join) -> Redis Queue -> Match Created
```

### WebRTC Connection Flow (with E2EE)
```
User A                     Signaling Server                     User B
  |                              |                                |
  |-- matchmaking:join --------->|                                |
  |                              |<-------- matchmaking:join -----|
  |<-- matchmaking:found --------|-------> matchmaking:found ---->|
  |                              |                                |
  |== E2EE Key Exchange (Phase 2) ================================|
  |-- publicKey (via signaling)->|-------> publicKey ------------>|
  |<-------- publicKey ----------|<------ publicKey --------------|
  |                              |                                |
  |== Encrypted Signaling ========================================|
  |-- encrypted(offer) -------->|-------> encrypted(offer) ----->|
  |<-------- encrypted(answer) -|<------ encrypted(answer) ------|
  |                              |                                |
  |================== P2P Video (WebRTC) =========================|
  |                                                               |
  |== E2EE Chat (Phase 3, via DataChannel) =======================|
  |-- e2ee:pubkey (DH exchange)----(DataChannel)---> e2ee:pubkey |
  |-- chat:encrypted -----------(DataChannel)---> decrypt ------->|
```

### Blind Karma Flow (Phase 4)
```
Client                         API Server                    SQLite
  |                              |                              |
  |-- generate token + blind --->|                              |
  |-- POST /blind/issue -------->|-- sign(blinded_token) ------>|
  |<-- blinded_signature --------|                              |
  |-- unblind signature          |                              |
  |                              |                              |
  | (later, unlinkable)          |                              |
  |-- POST /blind/redeem ------->|-- verify signature --------->|
  |                              |-- check double-spend ------->|
  |                              |-- credit karma XP ---------->|
  |<-- success ------------------|                              |
```

## Security Architecture (DTS||PES)

### Phase 1 - Privacy Utilities
- Fingerprint resistance and metadata stripping
- Shared E2EE types (`EncryptedPayload`, `KeyExchangeMessage`)

### Phase 2 - E2EE Signaling
- Curve25519 ECDH key exchange
- XSalsa20-Poly1305 authenticated encryption
- 24-byte random nonce per message

### Phase 3 - E2EE Chat
- Simplified Double Ratchet protocol
- Per-message key derivation with `crypto_kdf_derive_from_key`
- Forward secrecy via `sodium.memzero()` after each message
- Out-of-order message support (max 256 skipped keys)

### Phase 4 - Blind Signature Karma
- XOR blinding with Web Crypto API (SHA-256)
- HMAC-SHA256 server signing
- Double-spend prevention via `blind_karma_tokens` SQLite table
- Rate-limited issuance (10/hour/session)

### Phase 5 - TURN Relay & Privacy Controls
- Configurable `iceTransportPolicy: 'relay'` for IP anonymization
- ICE candidate filtering (block host/srflx, allow relay only)
- Privacy settings persisted via Zustand + localStorage
- Three privacy levels: Standard, Enhanced, Maximum

### Legacy Security
1. **JWT Tokens** - 7-day expiry, HS256 algorithm
2. **Session Storage** - Database-backed sessions
3. **Rate Limiting** - Per-user or per-IP limits
4. **CORS** - Restricted to frontend origin
5. **Password Hashing** - SHA-256 + salt with timing-safe comparison

See [SECURITY.md](SECURITY.md) for full DTS||PES documentation.

## Charactoid Bot System

The testbot package contains AI-powered bots that persistently sit in the matchmaking queue, providing immediate match availability for testing and early-launch scenarios.

### Bot Architecture

```
CharactoidBot
  ├── Socket.IO (auth, matchmaking, signaling relay)
  ├── WebRTCHandler (@roamhq/wrtc)
  │     ├── RTCPeerConnection (answerer pattern)
  │     ├── VideoSource → canvas animated avatar → RTCVideoSource → video track
  │     ├── AudioSource → silence/TTS PCM → RTCAudioSource → audio track
  │     └── DataChannel → chat messages (send/receive)
  └── AI Engine
        ├── ConversationEngine → OpenAI ChatGPT API (gpt-4o-mini)
        ├── PersonaManager → randomized bot personalities
        └── TTSEngine → OpenAI TTS API → PCM audio chunks
```

### Bot Lifecycle

1. **Auth** → Registers/logs in with human-like credentials
2. **Socket** → Connects to signaling server with JWT
3. **Queue** → Joins matchmaking queue with persona interests
4. **Match** → Receives match, initializes WebRTC components
5. **WebRTC** → Answers offer, sends video+audio tracks, opens data channel
6. **Chat** → Auto-opens conversation, responds via ChatGPT + TTS
7. **Rejoin** → After match ends, re-enters queue after 2s delay
