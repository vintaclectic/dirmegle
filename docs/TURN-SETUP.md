# TURN Setup — step by step

**Why you need this.** STUN alone works for most people. It fails for roughly
10–20% of users: anyone behind symmetric NAT, a corporate firewall, or some
mobile carrier-grade NAT. For those users the match succeeds, the chat connects,
and then **the video never appears**. They don't read that as "NAT traversal
failed" — they read it as *"this site is broken"* and leave. TURN is the relay
that carries the media when a direct peer-to-peer path is impossible.

You only need to do **one** of Options A, B, or C below.

---

## What the code already does

You do not need to write any code. `packages/api/src/routes/ice.ts` is finished
and handles all three shapes. It reads these env vars from the **root `.env`**
(the only `.env` the API loads — see `packages/api/src/env.ts`):

| Variable | Meaning |
|---|---|
| `TURN_SERVER` | One or more TURN URLs, comma-separated |
| `TURN_SECRET` | Shared secret for **ephemeral** credentials (preferred) |
| `TURN_USERNAME` / `TURN_CREDENTIAL` | **Static** credentials (simpler, long-lived) |
| `TURN_TTL_SECONDS` | Optional. Credential lifetime, default `43200` (12h) |

The client never sees a permanent credential. It calls `GET /api/ice` with its
JWT and gets back a short-lived credential. **Never put TURN credentials in
frontend code or a `VITE_` variable** — anything shipped to the browser is
public, and a permanent TURN password in a JS bundle is an open relay that the
whole internet can run traffic through on your bandwidth bill.

If `TURN_SECRET` is set, the API mints credentials per coturn's
`use-auth-secret` REST scheme (`username = "<expiry>:<userId>"`,
`credential = base64(HMAC-SHA1(secret, username))`). That is the right shape for
a real deployment because the credential expires on its own.

---

## Option A — Cloudflare Calls (recommended: cheapest, same dashboard)

1. Go to the Cloudflare dashboard, into the **DirMegle** account (the one that
   owns the `dirmegle.com` zone).
2. Left sidebar → **Calls** → **TURN** → **Create TURN App**. Name it `dirmegle`.
3. It gives you a **TURN Key ID** and a **TURN Key Secret**. Copy both.
4. Add to the **root** `/mnt/c/Users/VINTA/Documents/Code/dirmegle/.env`:

   ```bash
   TURN_SERVER=turn:turn.cloudflare.com:3478,turns:turn.cloudflare.com:5349
   TURN_USERNAME=<the TURN Key ID>
   TURN_CREDENTIAL=<the TURN Key Secret>
   ```

5. Restart and verify (see **Verify** below).

Cloudflare bills TURN by relayed gigabyte, with a free monthly allowance. For a
site at launch volume this is usually the cheapest path and needs no server.

---

## Option B — Twilio (most reliable, pay per GB)

1. Sign up at twilio.com, then Console → **Account** → **API keys & tokens**.
2. Copy your **Account SID** and **Auth Token**.
3. Twilio issues *time-limited* TURN credentials from its Tokens API rather than
   giving you a fixed password, so use the static slots with a token you refresh:

   ```bash
   TURN_SERVER=turn:global.turn.twilio.com:3478?transport=udp
   TURN_USERNAME=<username from a Twilio Token request>
   TURN_CREDENTIAL=<password from that same response>
   ```

Twilio has the widest network coverage, but it is the most expensive per GB of
the three.

---

## Option C — Self-hosted coturn (cheapest at scale, most work)

Best long-term if relay volume grows, because you pay only for a VPS and its
bandwidth. **It must run on a machine with a public IP** — not this WSL box
behind a residential router.

1. On a small public VPS (a $5–6/mo instance is plenty to start):

   ```bash
   sudo apt update && sudo apt install -y coturn
   sudo sed -i 's/#TURNSERVER_ENABLED/TURNSERVER_ENABLED/' /etc/default/coturn
   ```

2. Generate a strong secret and keep it:

   ```bash
   openssl rand -hex 32
   ```

3. Write `/etc/turnserver.conf` (replace the placeholders):

   ```conf
   listening-port=3478
   tls-listening-port=5349
   fingerprint
   use-auth-secret
   static-auth-secret=<the secret from step 2>
   realm=dirmegle.com
   total-quota=100
   stale-nonce=600
   # Your VPS's public IP:
   external-ip=<VPS_PUBLIC_IP>
   # TLS (get certs with certbot for turn.dirmegle.com):
   cert=/etc/letsencrypt/live/turn.dirmegle.com/fullchain.pem
   pkey=/etc/letsencrypt/live/turn.dirmegle.com/privkey.pem
   # Refuse relaying to private ranges — without this your TURN server can be
   # used to probe internal networks.
   no-multicast-peers
   denied-peer-ip=10.0.0.0-10.255.255.255
   denied-peer-ip=172.16.0.0-172.31.255.255
   denied-peer-ip=192.168.0.0-192.168.255.255
   ```

4. Open ports **3478/tcp+udp**, **5349/tcp+udp**, and **49152–65535/udp**
   (the relay range) in the VPS firewall and any cloud security group.

5. `sudo systemctl restart coturn && sudo systemctl enable coturn`

6. Point an `A` record `turn.dirmegle.com` → the VPS public IP (DNS-only / grey
   cloud — Cloudflare does not proxy TURN).

7. Add to the **root** `.env` — note this uses the **ephemeral** path:

   ```bash
   TURN_SERVER=turn:turn.dirmegle.com:3478,turns:turn.dirmegle.com:5349
   TURN_SECRET=<the same secret from step 2>
   ```

---

## Apply and verify (all options)

```bash
cd /mnt/c/Users/VINTA/Documents/Code/dirmegle
pm2 restart dirmegle-api --update-env
```

**1. Confirm the API is handing out TURN.** `/api/ice` requires a JWT (by
design — otherwise anyone could farm relay credentials):

```bash
TOKEN=$(curl -s -X POST https://dirmegle.com/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"YOUR_EMAIL","password":"YOUR_PASSWORD"}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["data"]["token"])')

curl -s https://dirmegle.com/api/ice -H "Authorization: Bearer $TOKEN"
```

You want **`"turnAvailable": true`** in the response. If it says `false`, the
API can see a TURN URL but no usable credential — recheck the variable names.

**2. Confirm the TURN server actually relays.** A green `/api/ice` only proves
config was read, not that packets flow. Use Google's ICE trickle tester:
<https://webrtc.github.io/samples/src/content/peerconnection/trickle-ice/>
Paste your TURN URL, username, and credential, then click *Gather candidates*.
You must see a candidate of type **`relay`**. If you only see `host` and `srflx`,
TURN is not working — the usual causes are a blocked relay port range or a
credential mismatch.

## Common failures

| Symptom | Cause |
|---|---|
| `turnAvailable: false` | `TURN_SERVER` set but no `TURN_SECRET` or username/credential pair |
| No `relay` candidate in trickle-ice | Ports 49152–65535/udp blocked, or wrong secret |
| Works on wifi, fails on corporate/mobile | UDP blocked outbound — you need the `turns:` TLS URL on 5349 |
| Credentials rejected after hours | Static credential expired at the provider; move to `TURN_SECRET` |
| Put creds in a `VITE_` var | Never do this — it publishes an open relay to every visitor |
