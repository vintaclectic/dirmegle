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
| `dirmegle.com` vanity domain | ⚠️ **two zones exist for the same name** — the one we can edit is not the one serving traffic — [Step 1](#step-1--pointing-dirmeglecom-at-it-owner-action-60-seconds) |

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

**The real cause, proven 2026-08-06: there are TWO Cloudflare zones for
`dirmegle.com`, in two different accounts. We can edit one. The internet reads
the other.** Every earlier diagnosis in this file (parking page, Error 1000,
"no credential") was a symptom of that one fact.

| | Zone we can edit | Zone actually serving traffic |
|---|---|---|
| Account | `DirMegle` (`0cbb17c0…`) | unknown — not reachable by our token |
| Nameservers | `brenda` / `merlin`.ns.cloudflare.com | `anuj` / `may`.ns.cloudflare.com |
| Zone status | `moved` (`activation_failure_reason: ns_mismatch`) | active |

The registrar delegates `dirmegle.com` to **`brenda`/`merlin`**, but those
nameservers answer with a *different* record set than `anuj`/`may`, and public
resolvers return the `anuj`/`may` answers. Cloudflare marks our zone `moved`
precisely because the nameservers it was assigned are not the ones the world
observes.

### How this was proven (not guessed)

A TXT record was written into the editable zone, then both nameserver pairs
were queried directly, bypassing every cache:

```
_seat3probe.dirmegle.com
  brenda.ns.cloudflare.com  → rcode 0, 1 answer     ← our zone has it
  may.ns.cloudflare.com     → rcode 3 (NXDOMAIN)    ← live zone does not
  anuj.ns.cloudflare.com    → rcode 3 (NXDOMAIN)    ← live zone does not
```

Two nameserver pairs, two different answers for the same name: two zones.
(The probe record was deleted afterwards; nothing was left behind.)

### Two Cloudflare errors, two distinct meanings

Both were hit while fixing this, and they are easy to confuse:

- **Error 1033** — `CNAME` → `<tunnel-id>.cfargotunnel.com` from a zone in a
  *different account* than the tunnel. Tunnel hostnames only resolve inside the
  tunnel's own account. Our tunnel lives in account `a500348d…`
  (`vintaclectic.com`); the `dirmegle.com` zone does not. **So the
  `cfargotunnel.com` target in older revisions of this doc cannot work here.**
- **Error 1014** — a *proxied* `CNAME` pointing at a hostname in another
  Cloudflare account. Fixed by setting the record to **DNS-only** (grey cloud).

The editable zone is therefore configured the only way that can work
cross-account — and it is already done:

| Type | Name | Target | Proxy |
|---|---|---|---|
| CNAME | `@` | `dirmegle.vintaclectic.com` | **DNS only** |
| CNAME | `www` | `dirmegle.vintaclectic.com` | **DNS only** |

**These records are live in the editable zone right now.** The moment the
nameserver mismatch is resolved, `dirmegle.com` serves the app with no restart,
no rebuild, and no code change — `packages/frontend/vite.config.ts` already
allowlists `dirmegle.com` and `www.dirmegle.com`.

### The owner action that finishes it

Only one thing is left, and it needs dashboard access, not code:

1. Log into Cloudflare and find **which account holds the `dirmegle.com` zone
   using `anuj`/`may`** — it is a different account than the one the supplied
   API token reaches, and possibly a different email.
2. **Either** delete that duplicate zone so the `brenda`/`merlin` zone (the one
   we can edit, already configured above) becomes authoritative — **or** add
   the same two DNS-only CNAMEs to `dirmegle.vintaclectic.com` in *that* zone.
3. If instead you want the registrar to follow our zone, set the nameservers at
   the registrar to exactly `brenda.ns.cloudflare.com` and
   `merlin.ns.cloudflare.com`, and remove any others.

Any one of the three works. Until then `dirmegle.com` cannot be fixed from this
machine — not for lack of a credential, but because the zone we hold the
credential *for* is not the zone the internet is reading.

### Verifying it worked

Check the **title**, never just the status code — a parking page (200), Error
1000/1014 (403), and Error 1033 (530) all look like "the server answered":

```bash
curl -s https://dirmegle.com | grep -o '<title>[^<]*</title>'
# ours (right):  <title>Dirmegle - Free Random Video Chat | …</title>
```

If a bare `error code: NNNN` comes back instead of a title, read it literally —
`1000` = proxied record targeting a Cloudflare IP, `1014` = proxied CNAME
across accounts (use DNS-only), `1033` = `cfargotunnel.com` target from outside
the tunnel's account.

Confirm *which zone* is answering before trusting any of it:

```bash
curl -s "https://cloudflare-dns.com/dns-query?name=dirmegle.com&type=NS" \
  -H 'accept: application/dns-json'
# expect brenda/merlin once the duplicate zone is resolved; anuj/may means
# the zone we cannot edit is still authoritative.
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
