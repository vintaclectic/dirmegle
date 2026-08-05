# Going live on dirmegle.com

**Everything that can be done from this machine is done and verified.**
One thing remains, and it needs an account only the owner can log into — see
[Step 1](#step-1--the-one-remaining-blocker).

## Current state (verified 2026-08-05)

| Piece | Status |
|---|---|
| API (`:4500`) | ✅ `dirmegle-api` under pm2 (cluster), `/health` 200 |
| Signaling (`:4501`) | ✅ `dirmegle-signaling` under pm2, `/health` 200, live queue depth |
| Frontend (`:4502`) | ✅ production build serving 200 |
| Host bots | ✅ `dirmegle-hostbots` online (`BOT_MODE=host`) |
| **Never-wait-alone** | ✅ **e2e PASS** — a lone queued user was matched by a summoned host bot |
| Billing | ✅ **LIVE** — `mode: live`, $7.77/mo + $70/yr, both intervals active |
| Stripe webhook | ✅ signed event accepted + handled; **forged signature rejected 400** |
| Single-origin proxy | ✅ `/api`, `/api/billing/status`, and the socket handshake all 200 through `:4502` |
| GitHub | ✅ **PUBLIC** — `vintaclectic/dirmegle`, MIT licensed |
| TURN | ⚠️ endpoint built (`GET /api/ice`), credentials not yet supplied — [Step 2](#step-2--turn-credentials) |
| `dirmegle.com` | ⛔ **blocked — [Step 1](#step-1--the-one-remaining-blocker)** |

## The deployed architecture: ONE origin

The tunnel routes `dirmegle.com` → vite preview on `:4502`, and preview proxies
`/api` → `:4500` and `/socket.io` → `:4501` (with `ws: true`).

This is deliberate and better than the three-hostname split originally planned:
the browser talks to exactly one origin, so there are no cross-origin cookie
rules and no CORS surprises between the page, the API, and the matchmaking
socket. It is already written into `~/.cloudflared/config.yml`.

Consequence for builds: **`VITE_API_URL` and `VITE_SOCKET_URL` must be empty**
so the client uses relative paths. See
`packages/frontend/.env.production.example` — it explains why *empty* rather
than *unset* matters (the source defaults are `localhost`, and a build with
them unset ships to users who then try to reach servers on their own machine —
the queue spins forever while every health check reports green).

## Step 1 — the one remaining blocker

`dirmegle.com` **is** on Cloudflare now (`brenda.ns` / `merlin.ns`), and it
resolves to Cloudflare IPs `172.67.218.148` / `104.21.86.113`. DNS is done.

The problem is **account access, not DNS**. The tunnel credential on this
machine (`~/.cloudflared/cert.pem`) is scoped to a single zone:

```
zoneID:    a930c99ee0ef22118414f017f6b3602d   (vintaclectic.com)
accountID: a500348dbe17f05782b1d228158da3f1
```

That token can see exactly one zone — `vintaclectic.com`. `dirmegle.com` lives
in a **different Cloudflare account** (or a different login on the same
account) that this machine holds no credential for.

This is why the routing command cannot work from here: running
`cloudflared tunnel route dns vintinuum api.dirmegle.com` does not fail — it
silently creates `api.dirmegle.com.vintaclectic.com` in the wrong zone. (That
stray record was created during verification and has been **deleted**; nothing
was left behind.)

Right now `https://dirmegle.com` returns **200 with a GoDaddy parking page**,
not our app. This is the failure mode to watch for, because "200 OK" looks like
success in a smoke test. Check the title, never just the status code:

```bash
curl -s https://dirmegle.com | grep -o '<title>[^<]*</title>'
# parked (wrong):  <title>dirmegle.com</title>
# ours   (right):  <title>Dirmegle - Free Random Video Chat | ...</title>
```

The CNAME records below replace that parking origin with the tunnel.

### To finish it, pick one:

**Option A — add the tunnel route from the account that owns dirmegle.com**
(recommended, ~2 minutes)

1. Log into the Cloudflare dashboard **as the account that holds `dirmegle.com`**.
2. Go to **DNS** for `dirmegle.com` and add two records:

   | Type | Name | Target | Proxy |
   |---|---|---|---|
   | CNAME | `@` | `d911c951-2b74-4181-8e6b-aa8a981575f1.cfargotunnel.com` | Proxied |
   | CNAME | `www` | `d911c951-2b74-4181-8e6b-aa8a981575f1.cfargotunnel.com` | Proxied |

   The tunnel ingress for both hostnames is **already configured** in
   `~/.cloudflared/config.yml`, so the site comes up the moment these records
   exist. No restart needed, but `pm2 restart vintinuum-named-tunnel` is safe.

**Option B — move `dirmegle.com` into the vintaclectic Cloudflare account**

Transfer the zone to account `a500348dbe17f05782b1d228158da3f1`, after which
this machine can run the routing itself:

```bash
cloudflared tunnel route dns vintinuum dirmegle.com
cloudflared tunnel route dns vintinuum www.dirmegle.com
```

> The tunnel is pinned to `protocol: http2` on purpose — cloudflared's QUIC
> path drops WebSocket `Upgrade` headers, which would break matchmaking
> outright while everything still looked healthy.

## Step 2 — TURN credentials

`GET /api/ice` is built, auth-gated, and ready. It serves **per-user expiring**
credentials (coturn `use-auth-secret` HMAC) so no relay password is ever baked
into the JS bundle — a permanent credential in a public bundle is an open relay
running on our bandwidth bill.

Only STUN is configured today. STUN alone fails for users behind symmetric NAT
or corporate firewalls — roughly 10–20% of real traffic, who get a match that
connects and then shows **no video**, which reads to them as "the site is
broken."

Set **one** of these in `.env` and restart the API:

```bash
# Preferred — ephemeral, credentials expire on their own:
TURN_SERVER=turn:your-turn-host:3478
TURN_SECRET=<the coturn static-auth-secret>

# Or static (simpler, long-lived credentials):
TURN_SERVER=turn:your-turn-host:3478
TURN_USERNAME=<user>
TURN_CREDENTIAL=<pass>
```

Providers: Cloudflare Calls, Twilio, or self-hosted coturn.
Verify with an authenticated `GET /api/ice` — it must report
`"turnAvailable": true`.

## Step 3 — money (already live)

Nothing to do. Recorded here so the setup is reproducible:

- Reuses the existing live Stripe account and its `$7.77/mo` + `$70/yr` prices
  (`price_1TrWdh…` / `price_1TrWdg…`).
- DirMegle has its **own** webhook endpoint (`we_1U13DO…`) pointed at
  `https://dirmegle.com/api/billing/webhook`, separate from Vintinuum's.
- Secrets live in the root `.env` (gitignored, never committed).

**One price, no tiers** — $7.77/mo or $70/yr buys everything. Karma tiers stay
*earned*: a paying newcomer still has to earn `legend`, and a free legend keeps
every badge. We sell reach and convenience, never the ladder.

## Deploy checklist (rebuilding after a change)

```bash
npm run build --workspace @dirmegle/shared    # build shared FIRST — stale
npm run build --workspace @dirmegle/api       # dist here caused a phantom
npm run build --workspace @dirmegle/frontend  # build failure once before
pm2 restart dirmegle-api --update-env         # --update-env or .env changes
pm2 restart dirmegle-signaling                # are silently ignored
```

Then re-verify the guarantee that matters most:

```bash
node packages/testbot/e2e-lonely-user.mjs     # must exit 0
```
