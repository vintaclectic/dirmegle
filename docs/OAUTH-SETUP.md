# OAuth Setup — Google & GitHub

## Current state (re-verified live 2026-08-07)

| Provider | Status | What's missing |
|---|---|---|
| **GitHub** | ✅ Working — wired and live | Nothing in the app. **One click needed at GitHub**: add the production callback URL (below). |
| **Google** | ⛔ Disabled | `GOOGLE_CLIENT_ID` is empty. The client *secret* is present, but a secret without its ID cannot authenticate. |

Check the live truth any time:

```bash
curl -s https://dirmegle.com/api/auth/providers
# {"success":true,"data":{"google":false,"github":true}}
```

The Auth modal reads that endpoint and **only renders a button for a provider
that actually works**, so no user ever clicks a button that 500s. When Google is
configured it appears automatically — no code change, no rebuild.

---

## Where the keys live — read this first

The API loads **exactly one** env file: the **repo root `.env`**
(`/mnt/c/Users/VINTA/Documents/Code/dirmegle/.env`), resolved in
`packages/api/src/env.ts`.

> ⚠️ `packages/api/.env` exists but is **never read by anything**. The GitHub
> keys sat there for months, which is why the buttons reported
> "OAuth is not configured" despite real credentials being on disk. Do not put
> keys there. Root `.env` only.

---

## GitHub — finish it (1 minute)

The credentials are already in the root `.env` and the redirect works.

**Verified live 2026-08-06** — `GET https://dirmegle.com/api/auth/github`
returns `302` to GitHub's consent screen already carrying the correct
production callback (`redirect_uri=https%3A%2F%2Fdirmegle.com%2Fapi%2Fauth%2Fgithub%2Fcallback`).
So the *outbound* half is done and needs nothing from you.

The one remaining step is at GitHub's end. GitHub only honours a callback it
has registered, so if that app still lists the `localhost` URL from
development, the user reaches the consent screen fine and then fails on the
**return** trip with `redirect_uri_mismatch`. Confirm the registered URL
matches:

1. Go to <https://github.com/settings/developers> → **OAuth Apps** → the
   DirMegle OAuth app (its client ID is the one in the root `.env` as
   `GITHUB_CLIENT_ID`).
2. Set **Authorization callback URL** to exactly:

   ```
   https://dirmegle.com/api/auth/github/callback
   ```

3. **Update application.**

GitHub allows only one callback URL per app. If you also want local dev, create
a second OAuth app pointing at `http://localhost:4500/api/auth/github/callback`
and swap the keys in `.env` when working locally.

Verify:

```bash
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" https://dirmegle.com/api/auth/github
# expect: 302 https://github.com/login/oauth/authorize?client_id=...
```

---

## Google — recover the missing client ID (5 minutes)

**Try this first — the client probably already exists.** The `GOOGLE_CLIENT_SECRET`
in the root `.env` starts with `GOCSPX-`, a prefix **only Google issues**. That
means a real DirMegle OAuth client was already created at some point and only
*half* the credential was pasted — the secret landed, the ID never did. A secret
without its ID cannot authenticate, which is the whole reason Google login is off.

So before creating anything new:

1. Open <https://console.cloud.google.com/apis/credentials>.
2. Look under **OAuth 2.0 Client IDs** for the existing DirMegle entry.
3. If it's there, copy its **Client ID**, paste it into the root `.env` as
   `GOOGLE_CLIENT_ID=`, and skip to step 6 below. Confirm its **Authorised
   redirect URIs** contains `https://dirmegle.com/api/auth/google/callback`.
   - If the console shows a *different* secret than the one in `.env`, take the
     new one — ID and secret must come from the **same** client.

Only if no such client exists, create one with the full walkthrough below.

**Can we reuse a Google key from another project?** Checked 2026-08-06, re-checked
2026-08-07 — **no.** Every other project's `.env` on this machine was searched for
a populated `GOOGLE_CLIENT_ID` and none exists, so there is nothing to borrow.

Worth knowing even if one had turned up: a Google OAuth client is bound to its
**authorised redirect URIs**. Another project's client would reject
`https://dirmegle.com/api/auth/google/callback` with `redirect_uri_mismatch`
until dirmegle.com were added to it — and pointing several products at one
client means a single revocation takes them all down together. Creating a
dedicated DirMegle client is both the faster path and the safer one.

1. <https://console.cloud.google.com/> → create or select a project (name it
   `DirMegle`).
2. **APIs & Services → OAuth consent screen**:
   - User type: **External**
   - App name `Dirmegle`, your support email, developer contact email
   - Scopes: `.../auth/userinfo.email` and `.../auth/userinfo.profile`
   - **Publish app** (while it is in *Testing*, only accounts you list can log
     in — this is the single most common reason Google login "works for me but
     not for users")
3. **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Name: `dirmegle-web`
   - **Authorised JavaScript origins:** `https://dirmegle.com`
   - **Authorised redirect URIs:** `https://dirmegle.com/api/auth/google/callback`
     (must match `GOOGLE_CALLBACK_URL` **character for character** — a trailing
     slash or `http` vs `https` will fail with `redirect_uri_mismatch`)
4. Copy the **Client ID** (ends in `.apps.googleusercontent.com`) and the
   **Client secret**.
5. Put them in the **root** `.env`:

   ```bash
   GOOGLE_CLIENT_ID=<the client id you just copied>
   GOOGLE_CLIENT_SECRET=<the client secret>
   GOOGLE_CALLBACK_URL=https://dirmegle.com/api/auth/google/callback
   ```

   > The secret already in `.env` (`GOCSPX-…`) belongs to an older client. If
   > the console shows a different secret for this new client ID, use the new
   > one — the ID and secret must come from the **same** client.

6. Apply and verify:

   ```bash
   pm2 restart dirmegle-api --update-env
   curl -s https://dirmegle.com/api/auth/providers   # google should be true
   ```

The Google button then appears in the Auth modal on its own.

---

## How the flow works

1. User clicks the provider button → browser goes to `/api/auth/<provider>`.
2. The API redirects to the provider's consent screen.
3. Provider redirects back to `/api/auth/<provider>/callback?code=…`.
4. The API exchanges the code for a token, fetches the profile, then finds or
   creates the user and issues a **DirMegle JWT**.
5. The API redirects to `${FRONTEND_URL}/auth/callback?token=…&user=…&new=…`.

`FRONTEND_URL` must be `https://dirmegle.com` in production, or step 5 sends
users to localhost after a successful login.

## Troubleshooting

| Error | Cause |
|---|---|
| `OAUTH_NOT_CONFIGURED` | Client ID empty in the **root** `.env`, or the API wasn't restarted with `--update-env` |
| `redirect_uri_mismatch` | Provider's registered callback ≠ `*_CALLBACK_URL` exactly |
| Google works for you, fails for others | Consent screen still in **Testing** — publish it |
| Login succeeds then lands on localhost | `FRONTEND_URL` not set to `https://dirmegle.com` |
| `access_denied` | User declined, or the app is unverified and requested sensitive scopes |
