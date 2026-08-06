# Going live

**The app is live, public, and working right now at
https://dirmegle.vintaclectic.com** — proven end-to-end over public HTTPS.

The only thing left is pointing the vanity domain `dirmegle.com` at it. That is
blocked by a Cloudflare **account boundary**, not by DNS or code: the zone and
the tunnel live in different accounts, and Cloudflare refuses to point one
account's hostname at another's — see
[Step 1](#step-1--pointing-dirmeglecom-at-it-owner-action-2-minutes).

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
| `dirmegle.com` vanity domain | ⚠️ **our zone IS authoritative**, but zone and tunnel are in different Cloudflare accounts, so every cross-account record is refused (1014/1033) — [Step 1](#step-1--pointing-dirmeglecom-at-it-owner-action-2-minutes) |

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

## Step 1 — pointing `dirmegle.com` at it (owner action, ~2 minutes)

**The real cause, re-proven 2026-08-06 with the owner-supplied API token: our
zone IS the authoritative one. The blocker is not DNS ownership — it is that
the zone and the tunnel live in two different Cloudflare accounts, and
Cloudflare forbids pointing one account's hostname at another's.**

This corrects an earlier revision of this doc, which concluded a rival
`anuj`/`may` zone was serving traffic. That conclusion came from querying a
probe record before it had propagated. Re-run after propagation, the result
inverts.

### How this was proven (not guessed)

A TXT record was written into the editable zone, then queried directly against
all four nameservers *and* against public DNS, after allowing propagation:

```
_seat1probe.dirmegle.com
  brenda.ns.cloudflare.com  → rcode 0, 1 answer   ← our zone answers
  merlin.ns.cloudflare.com  → rcode 0, 1 answer   ← our zone answers
  anuj.ns.cloudflare.com    → rcode 3 (NXDOMAIN)
  may.ns.cloudflare.com     → rcode 3 (NXDOMAIN)

public resolver (1.1.1.1 DoH) → Status 0, "seat1-verify"   ← THE WORLD READS OUR ZONE
```

The last line is the one that matters: a record we wrote is visible to the open
internet. Our zone is authoritative. (The probe was deleted afterwards.)

The registrar delegates to `brenda`/`merlin`, which is exactly our zone. The
Cloudflare dashboard's "not active yet" banner and the zone's `moved` status are
**stale metadata**, not the live truth — the apex resolves to our zone's proxy
IPs (`172.67.218.148` / `104.21.86.113`), which differ from
`dirmegle.vintaclectic.com`'s.

### The actual blocker: three accounts, two disjoint credentials

| Thing | Account | Reachable by |
|---|---|---|
| `dirmegle.com` zone | `DirMegle` (`0cbb17c0…`) | the owner-supplied API token |
| the tunnel + `vintaclectic.com` | `a500348d…` | `~/.cloudflared/cert.pem` |

Neither credential can see the other's account. Verified: the cert token's zone
lookup for `dirmegle.com` returns **count 0**; the API token cannot create
tunnels, Workers, rulesets, or page rules (`Authentication error` / `9109`).

### Every DNS-only route was tried, and each fails for a documented reason

| Attempt | Result | Why |
|---|---|---|
| `A` → Cloudflare IPs | **1000** | "DNS points to prohibited IP" — can't proxy to itself |
| proxied `CNAME` → `dirmegle.vintaclectic.com` | **1014** | cross-account proxied CNAME is banned |
| DNS-only `CNAME` → same | **1014** | grey cloud does not exempt it |
| proxied `CNAME` → `<id>.cfargotunnel.com` | **1033** | tunnel resolves only inside its own account |
| `A` → origin WAN IP | unreachable | residential IP, no port forwarding (and unsafe) |
| Cloudflare for SaaS custom hostname | unavailable | needs a paid plan + broader token scope |

This is not a missing step — it is a structural rule. **No record writable with
the current token can make `dirmegle.com` serve the app.**

### The owner action that finishes it — pick ONE

1. **Move the tunnel's hostnames into the DirMegle account (recommended).** In
   the DirMegle Cloudflare account, create a tunnel (Zero Trust → Networks →
   Tunnels), then run `cloudflared tunnel login` on this machine while logged
   into *that* account and re-route. One account owns both, and the cross-account
   rule stops applying.
2. **Add `dirmegle.com` to the account that owns the tunnel** (`a500348d…`, the
   one holding `vintaclectic.com`), then point the registrar's nameservers at the
   pair that account assigns. Then `cloudflared tunnel route dns` works directly.
3. **Issue a broader API token in the DirMegle account** (Zone → DNS → Edit *plus*
   Account → Workers Scripts → Edit, or Zone → Zone Settings/Rulesets → Edit) so a
   redirect rule or Worker can forward `dirmegle.com` →
   `https://dirmegle.vintaclectic.com`.

Options 1 and 2 make `dirmegle.com` serve the app directly. Option 3 makes it
redirect. `packages/frontend/vite.config.ts` already allowlists `dirmegle.com`
and `www.dirmegle.com`, so **none of them need a code change or rebuild.**

The apex and `www` CNAMEs are left **proxied** and pointing at
`dirmegle.vintaclectic.com`, so option 1 or 2 goes live the moment the account
boundary is removed.

### Verifying it worked

Check the **title**, never just the status code — a parking page (200), Error
1000/1014 (403), and Error 1033 (530) all look like "the server answered":

```bash
curl -s https://dirmegle.com | grep -o '<title>[^<]*</title>'
# ours (right):  <title>Dirmegle - Free Random Video Chat | …</title>
```

If a bare `error code: NNNN` comes back instead of a title, read it literally —
`1000` = record targeting a Cloudflare IP, `1014` = CNAME across accounts
(**DNS-only does NOT fix this — only same-account routing does**), `1033` =
`cfargotunnel.com` target from outside the tunnel's account.

Confirm which zone is authoritative by writing a record and reading it back from
the open internet — status codes and dashboard banners both lie here:

```bash
# after adding a TXT record, allow ~30s for propagation before trusting a NXDOMAIN
curl -s "https://cloudflare-dns.com/dns-query?name=_probe.dirmegle.com&type=TXT" \
  -H 'accept: application/dns-json'
# Status 0 + your value  → the zone you just edited IS authoritative
```

Querying too soon after the write returns NXDOMAIN and reads exactly like a
rival zone serving traffic. That false signal is what produced the earlier
"two zones" misdiagnosis — always let the record propagate first.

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
