# Contributing to DirMegle

DirMegle is open to improvements, upgrades, and new ideas. This guide gets you
from clone to a running local stack in about ten minutes.

## What DirMegle is

A next-generation social discovery arena: WebRTC video matchmaking with
gamification, karma, and tiered modes (`solo`, `duo`, `trio`, `party`, `arena`,
`topic`). It is a Node/TypeScript monorepo.

| Package | Role | Port |
|---|---|---|
| `packages/api` | Fastify REST API, auth, users, karma | 4500 |
| `packages/signaling` | Socket.IO + matchmaking + WebRTC signaling | 4501 |
| `packages/frontend` | React + Vite client | 4502 |
| `packages/workers` | Background jobs | — |
| `packages/testbot` | Charactoid host bots (see below) | — |
| `packages/shared` | Shared types + config | — |

## Prerequisites

- Node.js >= 18
- Redis (matchmaking queues and pub/sub live here)

```bash
# Redis via Docker
docker compose -f docker-compose.dev.yml up -d
# ...or natively
redis-server --daemonize yes
redis-cli ping   # expect PONG
```

## Setup

```bash
git clone https://github.com/vintaclectic/dirmegle.git
cd dirmegle
npm install
cp .env.example .env     # then edit; never commit .env
npm run build
```

## Running the stack

```bash
npm run dev              # api + signaling + frontend + workers
```

Or per-service, which is easier to read when debugging:

```bash
npm run dev:api
npm run dev:signaling
npm run dev:frontend
```

Health checks:

```bash
curl localhost:4500/health   # api
curl localhost:4501/health   # signaling — also reports live queue depth
```

## The Charactoid host bots

The hardest problem in a discovery app is the cold start: the first user to
arrive has nobody to talk to. DirMegle solves this with **demand-driven host
bots** (`packages/testbot`).

`HostBotSupervisor` polls the signaling server's queue depth and summons an
AI-driven host **only when a real user would otherwise wait alone**. When
enough humans are present to pair with each other, hosts retire. Real
human-to-human matching always takes precedence — a grace period gives it
first crack before any bot is summoned.

```bash
# Demand-driven hosts (default)
BOT_MODE=host node packages/testbot/dist/index.js

# Fixed pool, useful for load testing
BOT_MODE=static BOT_COUNT=4 node packages/testbot/dist/index.js
```

Tuning knobs (all optional, sensible defaults):

| Variable | Default | Meaning |
|---|---|---|
| `HOST_GRACE_MS` | `6000` | How long a human may wait before a host is summoned |
| `HOST_MAX` | `8` | Ceiling on concurrent hosts |
| `HOST_TICK_MS` | `2000` | Reconciliation interval |
| `HOST_MIN_LIFETIME_MS` | `60000` | A host is never retired mid-conversation |
| `HOST_RETIRE_AFTER_MS` | `30000` | Surplus hysteresis, prevents flapping |
| `OPENAI_API_KEY` | — | Enables AI chat + TTS; falls back to canned lines if unset |

Hosts are clearly a product decision, not a deception strategy: they exist to
make the arena feel alive at low traffic. Keep any changes honest — do not make
bots impersonate specific real people.

## Making a change

1. Fork and branch: `git checkout -b feat/your-thing`
2. Keep TypeScript clean: `npx tsc --noEmit` in the package you touched.
3. Build what you changed: `npm run build:api` / `:signaling` / `:frontend`
4. For matchmaking or bot changes, verify the core guarantee still holds —
   a single logged-in user, alone in the queue, must still get matched.
5. Open a PR describing the behavior change and how you tested it.

## Ground rules

- **Never commit secrets.** `.env`, `*.key`, and `*.pem` are gitignored; keep
  it that way. Use `.env.example` to document new variables.
- **No UI overlap.** Elements get their own space — nothing overlaps, overflows,
  or sits underneath something it wasn't designed to. Check 320 / 375 / 768 /
  1280 / 1920 px before submitting UI work.
- **Mobile matters.** Every surface should be fully functional on a phone.
- Match the surrounding code's style rather than introducing a new one.

## Reporting bugs and security issues

Open an issue for bugs, with steps to reproduce and what you expected.

For anything security-sensitive (auth bypass, data exposure, WebRTC abuse),
please report it privately via a GitHub security advisory rather than a public
issue. See `docs/SECURITY.md`.
