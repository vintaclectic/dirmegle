# The Growth Engine

How DirMegle gets to 20,000 users, what each part does, and how to run it.

This is the operator's guide. If you want the reasoning behind a specific
decision it is in the header comment of the file named beside each section —
those comments are the design record, this is the manual.

---

## The one number that matters

Not signups. **Concurrency** — how many people are on DirMegle at the same
moment, ratcheting upward and never falling back.

DirMegle is a two-sided realtime market: the Nth user's experience is decided
entirely by how many *other* people are online at that instant. An empty room is
a dead product no matter how many accounts exist. A cumulative signup total can
look healthy while the room is empty, which is exactly how a random-chat product
dies with a good-looking dashboard.

So every metric in this engine points at concurrency and its derivative.

---

## The four layers

```
  ACQUISITION   →   CONVERSION   →   ACTIVATION   →   VIRAL
  (trickle)         (funnel)         (matching)       (referral)
     ↑                                                    │
     └────────────────────────────────────────────────────┘
                    the loop closes here
```

| Layer | Question it answers | Where it lives |
|---|---|---|
| **Acquisition** | Where do people come from, and what do we say to get them? | `services/trickle.ts`, `services/broadcast.ts`, `constants/content.ts` |
| **Conversion** | Where do we lose them before they ever meet anyone? | `services/funnel.ts`, `constants/funnel.ts` |
| **Activation** | Did the product actually work for them? | `certifyActivation` in `services/funnel.ts` |
| **Viral** | Does each cohort recruit more than itself? | `services/referral.ts`, `services/growth.ts` |
| **Portfolio** | How does DirMegle's attention reach the other products? | `constants/portfolio.ts`, `components/growth/PortfolioNote.tsx` |

---

## 1. The funnel — where we lose people

Nine steps, from arrival to account:

```
land → engaged → cta → permission → media_ready → queued → matched → activated → signup
```

**Why this exists:** `acquisition` only writes a row at *registration*, so every
visitor who bounced before signing up — the overwhelming majority of traffic —
used to be invisible. That blind spot makes a bad **channel** and a bad
**landing page** look identical, and they have opposite fixes. Guessing wrong
costs months.

**How it is stored:** one row per visitor holding the deepest step reached, not
an event log. Bounded by visitors instead of pageviews, and every question
becomes a single indexed `GROUP BY`. The high-water mark is enforced by SQL
(`WHERE excluded.depth > funnel_visitors.depth`), not application code, so it is
race-free — and a user who matches, hangs up, and re-queues is correctly *not*
recorded as regressing.

**The trust boundary:** the client may report its own intent (`land` through
`queued`). Only the server may certify that the product worked (`matched`,
`activated`) — those are written from an observed match row and are rejected
outright from any client. A forged `activated` would corrupt the one metric the
roadmap is steered by.

**`signup` is deliberately LAST.** DirMegle lets you meet someone before you
register. Moving signup earlier would raise the signup number and lower
everything that matters.

**Read it at:** `/growth` (owner token required) → "Where we lose people". The
panel names the single biggest leak in a sentence and tells you what a drop
there usually means, because a funnel chart without interpretation gets stared
at and not acted on.

> **Expect the camera gate to be the biggest leak.** It is in every video
> product, it is invisible to every server-side analytics tool, and it is the
> highest-leverage thing you can fix.

---

## 2. The trickle — what we say, forever

Two wells, one budget.

**Live facts** — real numbers, when they are genuinely worth quoting (25+
conversations a day across 5+ countries, or a milestone crossing).

**Evergreen** — 23 angles that are true at zero users and still true at twenty
thousand. This well exists because the engine used to *require* volume before it
would speak, meaning it fell silent for exactly as long as marketing was the
only thing that mattered. A growth loop that only works once you have growth is
a victory lap, not a loop.

**Restraint is enforced in code, not by discipline:**

| Limit | Value | Why |
|---|---|---|
| Minimum gap between posts | 90 min | Bursts read as botlike |
| Maximum per UTC day | 6 | Across *all* kinds, milestones included |
| Angle cooldown | 21 days | An audience punishes repetition harder than silence |
| Reddit value:promo ratio | 9:1 | A subreddit is worth years; a spammy week ends it |

**Silence is a first-class outcome.** When every angle is resting the planner
returns `null` and nothing is posted. That is correct behaviour, not a
malfunction — the dashboard surfaces the reason verbatim so restraint is never
mistaken for a bug.

**Approve-first is absolute.** Nothing in this repo can post publicly. Every
candidate lands in Vinta's DirCoMedia queue and waits.

---

## 3. The calendar — the cadence floor

Lives in DirCoMedia: `backend/brand_configs/dirmegle.yaml`.

| Day | Ritual | Pillar |
|---|---|---|
| Mon | `monday_why_it_exists` | Why the product exists |
| Tue | `discovery_tuesday` | A connection story (anonymized) |
| Wed | `wednesday_how_it_works` | Craft — how it is actually built |
| Thu | `thursday_community_value` | **Generosity post** (the only Reddit day) |
| Fri | `friday_open_invitation` | Warm invitation |
| Sat | `saturday_quiet_hours` | The most human post of the week |
| Sun | *(silent)* | An account that never rests reads as automated |

The calendar supplies the **floor** of the cadence — scheduled, generated,
thematic. The app-side trickle supplies the **spikes** — reactive and factual.
They cannot double-post: each carries its own idempotency key, and the app
enforces a global budget across everything it emits.

---

## 4. The referral loop

Invites pay **days of the full product** to both sides. There is no higher tier
to dangle and nothing is held back, because a referral program that only rewards
the inviter is just asking users to do sales.

Three invariants are enforced by the database, not by application logic:

1. An account can be referred **at most once** (`UNIQUE invitee_id`).
2. A referral pays **at most once** (`paid_at` inside the payout transaction).
3. Payout requires **real usage across two distinct UTC days** — not a signup.

That third one is what makes the loop honest: it cannot be farmed by creating
accounts, only by bringing people who actually use the thing.

---

## 5. The portfolio funnel

The mechanism for *"take the attention from that and bring them to our other
products."*

**A referral is earned, not taken.** Another product is mentioned only to
someone DirMegle has already served — they had a real conversation, came back,
or invited somebody. At that moment a recommendation is a favour; at any other
moment it is an ad, and the credibility it burns is the same credibility the
referral loop runs on.

- One product at a time, **once per product per user, forever**
- 30-day cooldown between any two mentions
- **Forbidden** on match, queue, landing, auth — no gate overrides the surface
- Permitted only on the profile page, which the user chose to visit
- Dismissal is permanent, with no "are you sure?"
- Every card states *why you are seeing it*, in the copy

A user who has not earned it sees **nothing**. That is the most common outcome
and it is intended.

---

## Running it

### Environment

```bash
OWNER_API_TOKEN=          # openssl rand -hex 32 — gates the whole dashboard
INTERNAL_API_TOKEN=       # signaling → API match persistence (least privilege)
REFERRAL_FINGERPRINT_SALT=
GROWTH_TRICKLE=0          # set to 1 to ARM the marketing loop
```

Both token gates **fail closed**: unset means every request is rejected, never
that the route defaults open.

> **If `INTERNAL_API_TOKEN` is unset, matches are never persisted** — which
> silently disables referral qualification, zeroes every growth metric, and
> makes the funnel's bottom two steps unreachable. Check this first when the
> numbers look impossibly flat.

### Arming the trickle

```bash
GROWTH_TRICKLE=1     # then restart the API
```

Every 2 hours it *considers* posting. Most checks correctly decide not to.

### Endpoints

Public:

| Endpoint | Purpose |
|---|---|
| `GET /api/growth/pulse` | Live counter (cached 10s, rate-limited, aggregate only) |
| `POST /api/growth/land` | Anonymous arrival beacon |
| `POST /api/growth/step` | Funnel step (client-reportable steps only) |

Owner (`x-owner-token` header):

| Endpoint | Purpose |
|---|---|
| `GET /api/growth/dashboard` | Full snapshot |
| `GET /api/growth/funnel?days=7` | Conversion funnel + biggest leak |
| `GET /api/growth/channels?days=14` | Channels ranked by **activated**, not traffic |
| `GET /api/growth/planner` | What the trickle will say next, and Reddit's ratio |
| `GET /api/growth/curve?hours=24` | Concurrency time series |
| `POST /api/growth/evergreen` | Draft one evergreen candidate |
| `POST /api/growth/trickle` | Draft one candidate from live facts |
| `POST /api/growth/sample` | Force a concurrency sample |

### Reading the dashboard

Go to `/growth`, paste the owner token (held in sessionStorage only — never
localStorage, because a long-lived admin credential surviving a browser restart
is how those leak).

Read it in this order:

1. **Active now / peak** — is the room filling up? This is the whole objective.
2. **Viral k** — does the loop pay for itself? Above 1.0 growth compounds with
   zero marketing spend; below it, acquisition carries the load forever.
3. **Funnel** — only when 1 or 2 look wrong. It tells you *where* it is broken.
4. **Channels** — ranked by activated users, deliberately. A channel that sends
   10,000 people who never talk to anyone is worth less than one that sends 200
   who do; ranking by traffic would tell you to do more of the worthless thing.

---

## Diagnosing a stall

| Symptom | Look at | Likely cause |
|---|---|---|
| Traffic up, signups flat | `/growth/funnel` | A leak — find the step, read the diagnosis |
| Every metric is zero | `INTERNAL_API_TOKEN` | Matches are not being persisted |
| Big drop at `media_ready` | The camera prompt | We asked before we earned it |
| Big drop at `matched` | Concurrency, not UX | Nobody to match with — a supply problem |
| Big drop at `activated` | Matching quality / safety | People met and immediately left |
| k below 0.15 | `InvitePanel` | The loop is cosmetic; the ask is buried or unclear |
| Trickle posts nothing | `/growth/planner` | Usually correct — check the reason it gives |
| Reddit never promotes | `/growth/planner` | Needs 9 value posts first; that is the design |

---

## The doctrine this is built on

Every mechanism here passes all seven Retention Doctrine tests, but two carry
the most weight and are worth stating plainly:

**Generous, not predatory.** If a user read the source of this growth engine
they would shrug. The funnel records one integer per visitor — no content, no
peer identity, no fingerprint, no scroll or mouse tracking — and rows
self-destruct after 30 days. The referral pays both sides in full product. The
portfolio note appears once and takes a single click to kill forever. Every one
of those is a deliberate refusal of an easy short-term win.

**Alive, not just sticky.** The counter on the landing page is real. The
milestones are real. The trickle would rather say nothing than invent a number.
A growth engine that lies makes every other number in the product untrustworthy,
and trust is the only thing a random-video-chat product actually sells.
