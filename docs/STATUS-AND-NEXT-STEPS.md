# DirMegle — DO THIS NOW

You said: *"im not sure exactly the steps i need to do right now here."*
Here is the whole answer on one page, in order, with nothing to figure out.

## First, the part you do NOT have to do anything about

**DirMegle is live and working right now.** Verified this wake, over the real
public domain, not localhost:

| Thing you asked for | State | Proof |
|---|---|---|
| `dirmegle.com` serves the app | ✅ DONE | `200`, title *"Dirmegle - Free Random Video Chat"* |
| Signup works | ✅ FIXED | `POST /api/auth/register` → **201** + JWT |
| Login works | ✅ FIXED | `POST /api/auth/login` → **200** + JWT |
| The `Unexpected end of JSON input` error | ✅ **GONE** | API now returns real JSON every time |
| Host bots so nobody waits alone | ✅ WORKING | e2e ran **3/3 PASS** — a brand-new user alone in an empty queue got matched every time |
| Public on GitHub for contributors | ✅ DONE | `github.com/vintaclectic/dirmegle` public, everything pushed |
| GitHub login | ✅ WORKING | `/api/auth/github` → `302` to real consent screen |
| Server stability | ✅ STABLE | 5 processes online, ~31h uptime, crash loop dead |

**So: you can open dirmegle.com right now and it works.** Nothing below is
required to keep it running. Everything below is *improvement*.

---

## There are exactly 3 optional things left. Do them in this order.

### ① Google login — 5 minutes (the only real gap)

**What's actually wrong** — and it's much smaller than "set up Google OAuth":

You already created the Google OAuth client. The real secret is sitting in your
`.env` (it starts with `GOCSPX-`, which only Google issues). **But the Client ID
line is empty.** You pasted half the credential and moved on. A secret without
its ID cannot authenticate — that's the entire bug.

> I checked every other project on this PC for a Google client ID to reuse, as
> you asked. **There isn't one anywhere.** So there's nothing to borrow — but you
> don't need to borrow: your own ID already exists in the Google console. You
> just have to go copy it.

**Do this:**

1. Open <https://console.cloud.google.com/apis/credentials>
2. Under **OAuth 2.0 Client IDs**, click your existing DirMegle entry.
   *(Don't create a new one — it already exists.)*
3. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`.
4. Open the file `/mnt/c/Users/VINTA/Documents/Code/Dirmegle/.env`
   ⚠️ The **repo root** `.env` — NOT `packages/api/.env`. That second file is
   never read by anything; keys sat dead in it for months.
5. Find the empty line `GOOGLE_CLIENT_ID=` and paste the ID after the `=`.
6. While you're on that Google console page, confirm **Authorized redirect URIs**
   contains exactly:
   ```
   https://dirmegle.com/api/auth/google/callback
   ```
   If it still says `localhost`, users reach Google fine and then fail on the way
   back with `redirect_uri_mismatch`. Fix it here or Google login won't complete.
7. Restart the API:
   ```bash
   pm2 restart dirmegle-api
   ```
8. Confirm it took:
   ```bash
   curl -s https://dirmegle.com/api/auth/providers
   ```
   You want `{"google":true,"github":true}`.

**The Google button appears by itself the moment that flips true** — no rebuild,
no code change, no deploy. The login modal asks that endpoint and only renders
buttons for providers that actually work, which is why **no user is currently
seeing a broken Google button.** That's why this is safe to leave undone.

### ② GitHub login — 1 minute, and possibly already fine

GitHub already works from our side (verified: real `302` to the consent screen
carrying the correct production callback). The only thing that could break it is
on GitHub's end.

1. Go to <https://github.com/settings/developers> → **OAuth Apps** → DirMegle.
2. Make sure **Authorization callback URL** is exactly:
   ```
   https://dirmegle.com/api/auth/github/callback
   ```
3. **Update application.**

If it already says that, you're done — change nothing.

### ③ TURN — 10 minutes, do it before you promote the site

**Why it matters:** STUN (already configured) works for most people. It fails for
roughly **10–20% of users** — symmetric NAT, corporate firewalls, some mobile
carriers. Those users match, connect… and the video never appears. They don't
think *"NAT traversal failed."* They think **"this site is broken"** and never
come back.

Nothing is broken today; this just widens who can actually see video. **Cheapest
path (Cloudflare, same dashboard that already owns `dirmegle.com`):**

1. Cloudflare dashboard → the account owning `dirmegle.com`.
2. Sidebar → **Calls** → **TURN** → **Create TURN App**, name it `dirmegle`.
3. Copy the **TURN Key ID** and **TURN Key Secret**.
4. In the same **root** `.env`, set:
   ```
   TURN_SERVER=turn:turn.cloudflare.com:3478
   TURN_USERNAME=<TURN Key ID>
   TURN_CREDENTIAL=<TURN Key Secret>
   ```
5. `pm2 restart dirmegle-api`
6. Test at <https://icetest.info> — you want at least one **`relay`** candidate.

No code to write: `packages/api/src/routes/ice.ts` is already finished and hands
each client a short-lived credential over `GET /api/ice`.

> 🔒 **Never** put a TURN credential in frontend code or any `VITE_` variable.
> Anything shipped to the browser is public, and a permanent TURN password in a
> JS bundle is an open relay the whole internet can run traffic through — on your
> bandwidth bill.

Full options (self-hosted coturn, Twilio) are in `docs/TURN-SETUP.md`.

---

## The one-line summary

**DirMegle works right now and needs nothing from you to stay up.** When you
have five minutes, paste the Google Client ID (①) — it's the only genuine gap,
and it's half-finished rather than unstarted. Do TURN (③) before you push traffic
at the site, so the ~15% of users behind hard NAT see video instead of a black box.

## If you want to re-verify any of this yourself

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://dirmegle.com/     # 200
curl -s https://dirmegle.com/api/auth/providers                    # which logins work
pm2 list | grep dirmegle                                           # all online
cd /mnt/c/Users/VINTA/Documents/Code/Dirmegle/packages/testbot && node e2e-lonely-user.mjs   # host-bot proof
```
