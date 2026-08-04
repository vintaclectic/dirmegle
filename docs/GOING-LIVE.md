# Going live on dirmegle.com

Everything in this document except **Step 1** is already done and verified.
Step 1 needs a decision only the domain owner can make.

## Current state (verified 2026-08-04)

| Piece | Status |
|---|---|
| API (`:4500`) | ✅ `dirmegle-api` under pm2 (cluster), `/health` 200 |
| Signaling (`:4501`) | ✅ `dirmegle-signaling` under pm2, `/health` 200, reports live queue depth |
| Frontend (`:4502`) | ✅ builds clean, serves 200 |
| Host bots | ✅ `dirmegle-hostbots` online under pm2 (`BOT_MODE=host`) |
| Monetization | ✅ live — `/api/plans` serves, gated routes 401 without a token |
| Never-wait-alone | ✅ verified end-to-end — a lone queued user gets matched |
| GitHub | ✅ pushed to `vintaclectic/dirmegle`, MIT licensed, CONTRIBUTING added |
| `dirmegle.com` | ⛔ **blocked — see Step 1** |

## Step 1 — point dirmegle.com at the tunnel (needs the owner)

`dirmegle.com` currently resolves to **GoDaddy** nameservers:

```
dirmegle.com NS: ns75.domaincontrol.com, ns76.domaincontrol.com
```

The Cloudflare tunnel that already serves `api.vintaclectic.com` and
`app.dirhaven.com` can only route hostnames in zones held by the Cloudflare
account. `dirmegle.com` is not one of them — running
`cloudflared tunnel route dns vintinuum dirmegle.com` creates
`dirmegle.com.vintaclectic.com` instead, which is not what anyone wants.

Pick one:

### Option A — move the zone to Cloudflare (recommended)

Matches how `vintaclectic.com` and `dirhaven.com` already work, and gives the
tunnel, TLS, and DDoS protection for free.

1. Cloudflare dashboard → **Add a site** → `dirmegle.com`.
2. Cloudflare shows two assigned nameservers.
3. GoDaddy → `dirmegle.com` → **Nameservers** → **Change** → enter those two.
4. Wait for propagation (usually minutes, up to 24h).
5. Then Step 2 below becomes a one-liner.

### Option B — keep DNS at GoDaddy

Requires a public origin with a real IP and your own TLS; the named tunnel
cannot be used. Only worth it if the zone must stay at GoDaddy.

## Step 2 — route the hostname (after Option A)

```bash
cloudflared tunnel route dns vintinuum dirmegle.com
cloudflared tunnel route dns vintinuum www.dirmegle.com
```

Then add to `~/.cloudflared/config.yml`, **above** the final
`service: http_status:404` catch-all:

```yaml
  - hostname: dirmegle.com
    service: http://localhost:4502
    originRequest:
      disableChunkedEncoding: false
      keepAliveTimeout: 1h30m

  # Socket.IO/WebSocket signaling. Must be its own hostname: the matchmaking
  # transport is a long-lived upgrade and should not share the SPA origin.
  - hostname: signal.dirmegle.com
    service: http://localhost:4501
    originRequest:
      disableChunkedEncoding: false
      keepAliveTimeout: 1h30m

  - hostname: api.dirmegle.com
    service: http://localhost:4500
    originRequest:
      disableChunkedEncoding: false
      keepAliveTimeout: 1h30m
```

Restart the tunnel: `pm2 restart vintinuum-named-tunnel`

> The tunnel is pinned to `protocol: http2` on purpose — cloudflared's QUIC path
> drops WebSocket `Upgrade` headers, which would break signaling outright.

## Step 3 — point the frontend at the public origins

The built frontend needs the public URLs, not `localhost`. Set these before
`npm run build:frontend`:

```bash
VITE_API_URL=https://api.dirmegle.com
VITE_SIGNALING_URL=https://signal.dirmegle.com
```

Then update CORS so the browser is allowed to call them:

- `.env` → `CORS_ORIGINS=https://dirmegle.com,https://www.dirmegle.com`
- `packages/api/src/index.ts` — the `cors` origin allowlist
- `packages/signaling/src/index.ts` — `FRONTEND_ORIGIN` and the Socket.IO
  `cors.origin` allowlist

## Step 4 — TURN servers (required for real users)

Only STUN is configured today:

```
STUN_SERVERS=stun:stun.l.google.com:19302,...
TURN_SERVER=
```

STUN alone fails for users behind symmetric NAT or corporate firewalls —
roughly 10–20% of real traffic, who would see a connected match with no video.
Before any public launch, set `TURN_SERVER` / `TURN_USERNAME` /
`TURN_CREDENTIAL` (Cloudflare Calls, Twilio, or self-hosted coturn).

## Step 5 — make the repo public

The code is MIT licensed with a CONTRIBUTING guide and was audited for
secrets: `.env` was never committed and no live keys exist in tracked files.

Opening a repo is effectively irreversible — once public it can be cloned,
cached, and indexed — so this stays an owner decision:

```bash
gh repo edit vintaclectic/dirmegle --visibility public
```

## Step 6 — turn on revenue (Stripe)

The monetization spine is **built, wired, and live** — `/api/plans` serves the
three plans right now, entitlements are enforced server-side in
`usage_counters`, and streaks/likes/connections all persist. The only missing
piece is the payment processor that flips a row in `subscriptions`.

### 6a. The design rule that must not be broken

Plans sell **reach, control, and memory**. They never sell the karma ladder.

| Axis | How it's obtained | Can it be bought? |
|---|---|---|
| Karma tier (newbie → legend) | Earned by showing up | **Never** |
| Plan (free / plus / infinite) | Paid | Yes |

A paying newbie still has to earn `legend`. A free legend keeps every badge
they earned. This is the whole reason the revenue is non-predatory — nobody can
pay to look like they showed up when they didn't. Any future feature that lets
money touch the karma ladder breaks the trust that makes the badges mean
anything, and should be rejected on sight.

### 6b. Wire Stripe

1. Stripe dashboard → create two products with monthly + yearly prices that
   match `packages/shared/src/constants/monetization.ts`
   (Plus $7/mo · $70/yr, Infinite $19/mo · $190/yr). Keep the yearly at ten
   months — the "two months free" discount is the honest standard.
2. Put the keys in `.env` (never committed):
   ```
   STRIPE_SECRET_KEY=sk_live_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   STRIPE_PRICE_PLUS_MONTHLY=price_...
   STRIPE_PRICE_PLUS_YEARLY=price_...
   STRIPE_PRICE_INFINITE_MONTHLY=price_...
   STRIPE_PRICE_INFINITE_YEARLY=price_...
   ```
3. Add a checkout-session route plus a webhook that writes `subscriptions`
   (`plan`, `status`, `current_period_end`). Entitlements read from that table,
   so a paid row is all it takes for every gate to open.
4. **Verify entitlements server-side only.** The UI gate is a courtesy; the
   `usage_counters` table is the enforcement. Never trust a client-sent plan.

## The whole launch, in order

Everything above the line is done. Everything below needs the owner.

```
✅ host bots — a lone user always gets matched (e2e verified)
✅ api + signaling + frontend build clean
✅ api + signaling durable under pm2 (survive crash/reboot)
✅ monetization spine live and auth-gated
✅ pushed to github.com/vintaclectic/dirmegle (MIT + CONTRIBUTING)
────────────────────────────────────────────────────────────
1. Move dirmegle.com nameservers GoDaddy → Cloudflare   (Step 1)
2. Route the hostnames through the tunnel               (Step 2)
3. Rebuild the frontend against public origins + CORS   (Step 3)
4. Add TURN credentials — video breaks for ~10–20%      (Step 4)
5. Flip the repo public                                 (Step 5)
6. Add Stripe keys to start taking money                (Step 6)
```

Steps 2 and 3 are mechanical and can be run the moment step 1 propagates.
Step 4 is the one that silently ruins the launch if skipped: without TURN,
users behind symmetric NAT or a corporate firewall get a match that connects
and then shows no video, which reads as "the site is broken."
