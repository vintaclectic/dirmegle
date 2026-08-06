# Going live

**The app is live, public, and working right now at https://dirmegle.com** —
proven end-to-end over public HTTPS on the apex domain itself.

The long-running `dirmegle.com` blocker is **RESOLVED**. It was a Cloudflare
account boundary, never DNS or code: the zone and the tunnel lived in different
accounts, and Cloudflare refuses to point one account's hostname at another's.
The fix was to give DirMegle its **own tunnel inside its own account** — see
[Step 1](#step-1--dirmeglecom-resolved).

## Current state (verified 2026-08-06)

| Piece | Status |
|---|---|
| API (`:4500`) | ✅ `dirmegle-api` under pm2 (cluster), `/health` 200 |
| Signaling (`:4501`) | ✅ `dirmegle-signaling` under pm2, `/health` 200, live queue depth |
| Frontend (`:4502`) | ✅ production build serving 200 |
| Host bots | ✅ `dirmegle-hostbots` online (`BOT_MODE=host`) |
| **Public URL** | ✅ **LIVE — https://dirmegle.com (200)**, plus `www` and `dirmegle.vintaclectic.com` |
| DirMegle tunnel | ✅ `dirmegle-tunnel` under pm2, 4 edge connections registered |
| **Never-wait-alone** | ✅ **e2e PASS over the PUBLIC origin** — a lone queued user was matched by a summoned host bot |
| Billing | ✅ **LIVE** — `mode: live`, $7.77/mo + $70/yr, both intervals active |
| Stripe webhook | ✅ signed event accepted + handled; **forged signature rejected 400** |
| Single-origin proxy | ✅ `/api`, `/api/billing/status`, and the socket handshake all 200 through `:4502` |
| GitHub | ✅ **PUBLIC** — `vintaclectic/dirmegle`, MIT licensed |
| TURN | ⚠️ endpoint built (`GET /api/ice`), credentials not yet supplied — [Step 2](#step-2--turn-credentials) |
| `dirmegle.com` vanity domain | ✅ **RESOLVED — serves the app directly** via a second tunnel co-located with the zone ([Step 1](#step-1--dirmeglecom-resolved)) |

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

**https://dirmegle.com** — open it in any browser, anywhere.

This is the real app on the real internet, not a localhost demo. Verified
2026-08-06 by registering brand-new accounts **against the apex domain over
public HTTPS**, joining the solo queue **alone**, and getting matched by a
summoned host bot — three consecutive runs, all exit 0:

```
$ API_URL=https://dirmegle.com SIGNALING_URL=https://dirmegle.com \
    node packages/testbot/e2e-lonely-user.mjs

[e2e] registered e2e019065215
[e2e] connected as e2e019065215; joining "solo" queue ALONE
[e2e] queued, position 1
[e2e] MATCH FOUND matchId=e006876f-06ca-48c6-88e6-1188efe8bb8b
[e2e] PASS — expected a match, got a match      exit 0
```

That is the never-wait-alone guarantee proven **through Cloudflare over the
exact path a real user takes**, on the canonical domain — not against localhost
and not on a fallback hostname.

## Step 1 — `dirmegle.com` (RESOLVED)

**Solved 2026-08-06.** `https://dirmegle.com` and `https://www.dirmegle.com`
both serve the app directly (200, correct `<title>`, `/api/plans` 200,
`/socket.io` 200, `/api/ice` correctly gated 401).

**The cause was never DNS ownership.** Our zone was authoritative the whole
time. The blocker was that the zone and the tunnel lived in two different
Cloudflare accounts, and Cloudflare forbids pointing one account's hostname at
another's. The fix was therefore not a DNS record — it was **putting a tunnel
inside the same account as the zone.**

### The fix, exactly as applied

The owner created a tunnel in the **DirMegle** Cloudflare account and supplied
its service token. That token is a base64 JSON blob carrying everything needed
to run the tunnel headlessly — no browser `cloudflared tunnel login` required:

```jsonc
{ "a": "<AccountTag>", "t": "<TunnelID>", "s": "<TunnelSecret>" }
```

Decoding it into `~/.cloudflared/<TunnelID>.json` as
`{AccountTag, TunnelID, TunnelSecret}` produces a valid credentials file. The
decisive check: the token's **AccountTag matched the account that owns the
`dirmegle.com` zone** — that co-location is the entire fix.

Then:

1. `~/.cloudflared/dirmegle.yml` — its own config, ingress `dirmegle.com` and
   `www.dirmegle.com` → `http://localhost:4502`, pinned to `protocol: http2`.
2. Apex and `www` CNAMEs repointed to `<TunnelID>.cfargotunnel.com`, proxied.
   **Both were accepted with no 1014/1033** — the proof the boundary was gone.
3. `pm2 start ~/cloudflared --name dirmegle-tunnel -- tunnel --config
   ~/.cloudflared/dirmegle.yml run`, then `pm2 save`.

**Two tunnels now run side by side, and that is correct, not redundant:** a
`cloudflared` process is bound to exactly one tunnel's credentials, so two
Cloudflare accounts cannot share one daemon.

| Tunnel | pm2 name | Account | Serves |
|---|---|---|---|
| `7c8708e8…` | `dirmegle-tunnel` | DirMegle (`0cbb17c0…`) | `dirmegle.com`, `www.dirmegle.com` |
| `d911c951…` | `vintinuum-named-tunnel` | `a500348d…` | `api`/`board`/`dirmegle`.`vintaclectic.com`, `app.dirhaven.com` |

The dead `dirmegle.com` / `www` entries were removed from the *old* tunnel's
config: that account can never serve them, so leaving them would be dead config
quietly shadowing the truth.

### Why the earlier diagnoses were wrong (keep this — the traps repeat)

**Trap 1 — the 200 that isn't yours.** A GoDaddy parking page returns 200. Check
the `<title>`, never the status code alone.

**Trap 2 — querying a probe before it propagates.** A TXT record read back too
soon returns NXDOMAIN, which looks *exactly* like a rival zone serving traffic.
That false signal produced an earlier "two duplicate zones" misdiagnosis. Always
allow ~30s, then read from a public resolver:

```bash
curl -s "https://cloudflare-dns.com/dns-query?name=_probe.dirmegle.com&type=TXT" \
  -H 'accept: application/dns-json'
# Status 0 + your value → the zone you just edited IS authoritative
```

**Trap 3 — trusting the dashboard.** The "not active on Cloudflare yet" banner
and the zone's `moved` status were **stale metadata** while the zone was in fact
answering the open internet.

This corrects two earlier revisions of this doc: one concluded a rival
`anuj`/`may` zone was serving traffic (it was a probe read before it had
propagated), and one concluded the domain needed to move registrars (it did
not — it needed a tunnel in its own account).

### The rules that made every DNS-only attempt fail

Kept because they explain *why* no record could have worked, and they will
bite again on the next domain:

| Attempt | Result | Why |
|---|---|---|
| `A` → Cloudflare IPs | **1000** | "DNS points to prohibited IP" — can't proxy to itself |
| proxied `CNAME` → another account's hostname | **1014** | cross-account proxied CNAME is banned |
| DNS-only `CNAME` → same | **1014** | grey cloud does **not** exempt it |
| proxied `CNAME` → `<id>.cfargotunnel.com` | **1033** | tunnel resolves only inside its own account |
| `A` → origin WAN IP | unreachable | residential IP, no port forwarding (and unsafe) |
| Cloudflare for SaaS custom hostname | unavailable | needs a paid plan + broader token scope |

These are structural rules, not misconfigurations. **Same-account routing is
the only fix for 1014/1033** — which is exactly what was done above.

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

The full green check, and the one to re-run after any deploy:

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://dirmegle.com/                        # 200
curl -s -o /dev/null -w "%{http_code}\n" https://www.dirmegle.com/                    # 200
curl -s -o /dev/null -w "%{http_code}\n" https://dirmegle.com/api/plans               # 200
curl -s -o /dev/null -w "%{http_code}\n" "https://dirmegle.com/socket.io/?EIO=4&transport=polling"  # 200
curl -s -o /dev/null -w "%{http_code}\n" https://dirmegle.com/api/ice                 # 401 (gated — correct)
```

`/api/ice` returning **401 is the pass**, not a failure: ICE credentials must
never be served unauthenticated.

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

Then re-verify the guarantee that matters most — **against the public apex**,
not localhost, because a localhost pass can hide a broken edge/DNS path:

```bash
API_URL=https://dirmegle.com SIGNALING_URL=https://dirmegle.com \
  node packages/testbot/e2e-lonely-user.mjs   # must exit 0
```

If the tunnel itself needs a bounce: `pm2 restart dirmegle-tunnel`. Confirm it
re-registered before trusting it (`pm2 logs dirmegle-tunnel --nostream | grep
"Registered tunnel connection"` — expect 4).
