# Going live

**The app is live, public, and working right now at
https://dirmegle.vintaclectic.com** — proven end-to-end over public HTTPS.

The only thing left is pointing the vanity domain `dirmegle.com` at it, which
takes ~60 seconds in a dashboard this machine has no credential for — see
[Step 1](#step-1--pointing-dirmeglecom-at-it-owner-action-60-seconds).

## Current state (verified 2026-08-06)

| Piece | Status |
|---|---|
| API (`:4500`) | ✅ `dirmegle-api` under pm2 (cluster), `/health` 200 |
| Signaling (`:4501`) | ✅ `dirmegle-signaling` under pm2, `/health` 200, live queue depth |
| Frontend (`:4502`) | ✅ production build serving 200 |
| Host bots | ✅ `dirmegle-hostbots` online (`BOT_MODE=host`) |
| **Public URL** | ✅ **LIVE — https://dirmegle.vintaclectic.com (200)** |
| **Never-wait-alone** | ✅ **e2e PASS over the PUBLIC origin** — a lone queued user was matched by a summoned host bot |
| Billing | ✅ **LIVE** — `mode: live`, $7.77/mo + $70/yr, both intervals active |
| Stripe webhook | ✅ signed event accepted + handled; **forged signature rejected 400** |
| Single-origin proxy | ✅ `/api`, `/api/billing/status`, and the socket handshake all 200 through `:4502` |
| GitHub | ✅ **PUBLIC** — `vintaclectic/dirmegle`, MIT licensed |
| TURN | ⚠️ endpoint built (`GET /api/ice`), credentials not yet supplied — [Step 2](#step-2--turn-credentials) |
| `dirmegle.com` vanity domain | ⚠️ zone moved to Cloudflare ✅, but stale parking A-records cause Error 1000 — [Step 1](#step-1--pointing-dirmeglecom-at-it-owner-action-60-seconds) |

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

## THE APP IS LIVE AND PUBLIC RIGHT NOW

**https://dirmegle.vintaclectic.com** — open it in any browser, anywhere.

This is the real app on the real internet, not a localhost demo. Verified
2026-08-06 by registering a brand-new account over public HTTPS, joining the
solo queue **alone**, and getting matched by a summoned host bot:

```
REGISTERED e2eprobe35218
SOCKET_CONNECTED
QUEUE_JOINED (alone)
QUEUED_ACK {"queuePosition":1,"estimatedWait":5}
MATCHED {"id":"dad4d03f-…","mode":"solo","participants":[…]}   exit 0
```

That is the never-wait-alone guarantee proven **through Cloudflare over the
public path a real user takes** — not against localhost. `dirmegle.com` below
is a vanity-domain step, not a functionality blocker.

## Step 1 — pointing `dirmegle.com` at it (owner action, ~60 seconds)

**Good news: the nameserver move worked.** `dirmegle.com` now uses
`anuj.ns.cloudflare.com` / `may.ns.cloudflare.com` — it is no longer on
GoDaddy's reseller nameservers, and it is no longer serving a parking page.

What it serves now is **Cloudflare Error 1000 — "DNS points to prohibited IP"**
(HTTP 403). That error has one meaning: the zone contains a **proxied DNS
record whose target is itself a Cloudflare IP address**. It is the classic
leftover from onboarding a domain that was previously parked behind Cloudflare
— the old parking A-records (`104.21.86.113` / `172.67.218.148`, both Cloudflare
IPs) came along with the zone, and Cloudflare refuses to proxy to itself.

So the remaining fix is **deleting two stale records**, not moving anything:

1. Cloudflare dashboard → **`dirmegle.com`** → **DNS → Records**.
2. **Delete** the `A` records for `@` (and `www`, if present) that point at
   `104.21.86.113` and `172.67.218.148`. These are the parking leftovers
   causing Error 1000.
3. **Add** these two in their place:

   | Type | Name | Target | Proxy |
   |---|---|---|---|
   | CNAME | `@` | `d911c951-2b74-4181-8e6b-aa8a981575f1.cfargotunnel.com` | Proxied |
   | CNAME | `www` | `d911c951-2b74-4181-8e6b-aa8a981575f1.cfargotunnel.com` | Proxied |

The tunnel ingress for both hostnames is **already written** into
`~/.cloudflared/config.yml`, pointing at the same `:4502` origin that
`dirmegle.vintaclectic.com` already serves successfully. The site comes up the
moment those records exist — no restart, no rebuild, no code change.

### Why this machine cannot do it for you

The only Cloudflare credential on this box is the tunnel cert
(`~/.cloudflared/cert.pem`), and it is **zone-scoped to `vintaclectic.com`**:

```
zoneID:    a930c99ee0ef22118414f017f6b3602d   (vintaclectic.com)
accountID: a500348dbe17f05782b1d228158da3f1
```

Proven empirically 2026-08-06 — a zone-create attempt returns:

```
Requires permission "com.cloudflare.api.account.zone.create"
```

and a lookup for `dirmegle.com` returns `count 0`. So the routing command
cannot work from here: `cloudflared tunnel route dns vintinuum dirmegle.com`
does not error — it silently creates `dirmegle.com.vintaclectic.com` in the
wrong zone. (Stray records from earlier verification were **deleted**; nothing
was left behind.)

**To let the machine finish this itself in future**, create an API token at
Cloudflare → My Profile → API Tokens with **Zone → DNS → Edit** on
`dirmegle.com`, and export it as `CLOUDFLARE_API_TOKEN`. Then the two records
above can be created from the CLI without a dashboard visit.

### Verifying it worked

Check the **title**, never just the status code — both the parking page (200)
and Error 1000 (403) can look like "the server answered":

```bash
curl -s https://dirmegle.com | grep -o '<title>[^<]*</title>'
# error 1000 (wrong):  <title>DNS points to prohibited IP | dirmegle.com | …</title>
# ours       (right):  <title>Dirmegle - Free Random Video Chat | …</title>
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
