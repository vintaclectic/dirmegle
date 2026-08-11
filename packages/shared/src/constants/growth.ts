/**
 * Growth constants — the shape of "are we winning?"
 *
 * THE LOAD-BEARING IDEA: the goal is not 20,000 signups. It is a
 * **concurrency floor that only ever ratchets upward**. A signup that never
 * comes back is a rounding error; a person who is on the site right now is the
 * entire product, because DirMegle is a two-sided realtime market — the Nth
 * user's experience is determined by how many *other* people are online at that
 * instant. Empty room, dead product. So every metric here is oriented to
 * concurrency and its derivative, never to a vanity cumulative total.
 *
 * That reframing is why this file exists instead of a generic analytics dump:
 * it names the four numbers that actually predict survival, and refuses to
 * elevate the ones that merely feel good.
 */

/**
 * A user counts as "active right now" if they've touched the API within this
 * window. Chosen at 5 minutes because a WebRTC match plus the lobby heartbeat
 * both refresh well inside it, so a person in a long conversation is never
 * miscounted as gone — while someone who closed the tab drops off fast enough
 * that the number stays honest.
 */
export const ACTIVE_NOW_WINDOW_MINUTES = 5;

/**
 * The concurrency ratchet. We record the highest-ever concurrent count and the
 * highest for today. The ratchet is the product's real scoreboard: Vinta's
 * directive is "as many users active at any moment, progressing upward
 * infinitely." A peak that never falls is the only proof of that.
 */
export const PEAK_KINDS = ['all_time', 'today'] as const;
export type PeakKind = (typeof PEAK_KINDS)[number];

/**
 * How often the sampler writes a concurrency row. Every 60s gives 1,440
 * samples/day — enough to draw a real curve and find the dead hours (which is
 * where marketing spend should point), at ~50KB/year. Cheap truth.
 */
export const CONCURRENCY_SAMPLE_INTERVAL_MS = 60_000;

/** Samples older than this are rolled up to hourly and the raw rows dropped. */
export const CONCURRENCY_RAW_RETENTION_DAYS = 14;

/**
 * VIRAL COEFFICIENT (k) — the one number that decides whether growth is
 * exponential or a treadmill.
 *
 *   k = (invites sent per user) × (conversion rate per invite)
 *
 * k > 1.0 means every cohort recruits more than itself and growth compounds
 * with zero marketing spend. k < 1.0 means paid/organic acquisition must carry
 * the load forever. We compute it over a trailing window rather than all-time,
 * because all-time k is dominated by ancient cohorts and hides the fact that
 * the loop broke last Tuesday.
 */
export const VIRAL_WINDOW_DAYS = 30;

/** k at or above this is compounding growth — the target state. */
export const VIRAL_K_COMPOUNDING = 1.0;
/** k below this means the loop is effectively cosmetic and needs redesign. */
export const VIRAL_K_WEAK = 0.15;

/**
 * Milestones that are worth telling the world about.
 *
 * Every entry here is a **broadcast trigger**: when total users crosses one of
 * these, the growth service emits a DirCoMedia broadcast candidate so the win
 * is marketed automatically. The ladder is dense at the bottom (early proof
 * matters and momentum is fragile) and sparse at the top.
 *
 * Retention Doctrine test 6 (flagged, measured, transparent): these fire
 * approve-first, never auto-post, so a milestone tweet is always a human
 * decision even though the *detection* is automatic.
 */
export const USER_MILESTONES = [
  100, 250, 500, 1_000, 2_500, 5_000, 10_000, 20_000,
  50_000, 100_000, 250_000, 500_000, 1_000_000,
] as const;

/**
 * Concurrency milestones — the number Vinta actually cares about. Crossing a
 * concurrency peak is a better story than a cumulative signup count because it
 * proves the room is full, not that it was once visited.
 */
export const CONCURRENT_MILESTONES = [
  10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000,
] as const;

/** The highest milestone at or below `n`, or null. */
export function milestoneReached(
  n: number,
  ladder: readonly number[]
): number | null {
  let reached: number | null = null;
  for (const m of ladder) if (n >= m) reached = m;
  return reached;
}

/** The next milestone strictly above `n`, or null past the top. */
export function nextMilestone(
  n: number,
  ladder: readonly number[]
): number | null {
  return ladder.find((m) => m > n) ?? null;
}

/**
 * ACQUISITION CHANNELS — where a user came from.
 *
 * Deliberately a closed set. An open-ended `utm_source` field becomes garbage
 * within a month (typos, casing, bots injecting values) and then nobody trusts
 * the attribution report. Unrecognized sources normalize to 'other', which is
 * honest, and 'direct' means we genuinely don't know.
 */
export const ACQUISITION_CHANNELS = [
  'direct',
  'referral',
  'twitter',
  'reddit',
  'instagram',
  'tiktok',
  'youtube',
  'discord',
  'search',
  'producthunt',
  'hackernews',
  'other',
] as const;
export type AcquisitionChannel = (typeof ACQUISITION_CHANNELS)[number];

/**
 * Hostname → channel. Matched on DOMAIN LABELS, never on raw substrings.
 *
 * WHY THIS IS A TABLE AND NOT A CHAIN OF `includes()`
 * --------------------------------------------------
 * The obvious implementation — `if (s.includes('t.co')) return 'twitter'` —
 * is silently, catastrophically wrong: the string "reddit.com" CONTAINS "t.co"
 * ("reddi[t.co]m"). Every Reddit referral would be filed as Twitter, and the
 * channel report that acquisition effort is judged on would point at the wrong
 * platform. The same trap catches "hot.com", "payment.co", and any host whose
 * text happens to span a short domain.
 *
 * So matching is done on parsed hostname labels with an exact-or-suffix rule:
 * a referrer matches `t.co` only if its hostname IS `t.co` or ENDS WITH `.t.co`.
 * That is the only comparison that cannot produce a false positive.
 */
const HOST_CHANNELS: { hosts: readonly string[]; channel: AcquisitionChannel }[] = [
  { hosts: ['t.co', 'twitter.com', 'x.com'], channel: 'twitter' },
  { hosts: ['reddit.com', 'redd.it'], channel: 'reddit' },
  { hosts: ['instagram.com', 'ig.me'], channel: 'instagram' },
  { hosts: ['tiktok.com'], channel: 'tiktok' },
  { hosts: ['youtube.com', 'youtu.be'], channel: 'youtube' },
  { hosts: ['discord.com', 'discord.gg'], channel: 'discord' },
  { hosts: ['producthunt.com'], channel: 'producthunt' },
  { hosts: ['news.ycombinator.com'], channel: 'hackernews' },
  { hosts: ['google.com', 'bing.com', 'duckduckgo.com', 'search.yahoo.com'], channel: 'search' },
];

/** True when `host` is exactly `domain` or a subdomain of it. */
function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/**
 * Map a raw referrer/utm value onto the closed channel set. One function so the
 * normalization can never drift between the landing tracker and the dashboard
 * that reports on it.
 *
 * Accepts either a bare channel name (from `utm_source`) or a full URL (from
 * `document.referrer`), because both arrive in practice and the caller should
 * not have to know which it holds.
 */
export function normalizeChannel(raw: string | null | undefined): AcquisitionChannel {
  if (!raw) return 'direct';
  const s = raw.trim().toLowerCase();
  if (!s) return 'direct';

  // A bare, already-valid channel name (the utm_source case) wins outright.
  if ((ACQUISITION_CHANNELS as readonly string[]).includes(s)) {
    return s as AcquisitionChannel;
  }

  // Anything else is treated as a URL. Extract the hostname properly; a
  // referrer that isn't a parseable URL tells us nothing and becomes 'other'.
  let host: string;
  try {
    host = new URL(s.includes('://') ? s : `https://${s}`).hostname.replace(/^www\./, '');
  } catch {
    return 'other';
  }
  if (!host) return 'other';

  for (const { hosts, channel } of HOST_CHANNELS) {
    for (const domain of hosts) {
      if (hostMatches(host, domain)) return channel;
    }
  }

  return 'other';
}

/**
 * The public "social proof" payload. Shown to every visitor on the landing
 * page, so it is deliberately tiny and contains ZERO per-user data.
 *
 * Retention Doctrine test 1 (generous, not predatory): these numbers are real.
 * We never inflate the live count with fake browsers, because a user who
 * discovers the counter lies stops trusting the karma score, the match queue,
 * and everything else. Honest social proof is a compounding asset; fake social
 * proof is a loan against the brand.
 */
export interface PublicGrowthPulse {
  /** People on DirMegle right now. Real. */
  activeNow: number;
  /** Highest concurrent today — makes a quiet moment feel like a lull, not a graveyard. */
  peakToday: number;
  /** Conversations connected in the last 24h. */
  matchesToday: number;
  /** Total humans who've ever joined. */
  totalUsers: number;
  /** Countries represented — the "this is a world, not a room" signal. */
  countries: number;
}

/**
 * The owner-only growth snapshot. Everything Vinta needs to steer acquisition
 * in one object, so the dashboard is a single request and never a waterfall.
 */
export interface GrowthSnapshot {
  activeNow: number;
  peakToday: number;
  peakAllTime: number;
  totalUsers: number;
  signupsToday: number;
  signupsYesterday: number;
  signups7d: number;
  signups30d: number;
  /** Day-over-day signup growth as a ratio (1.0 = flat). */
  signupGrowthRate: number;
  matchesToday: number;
  matches7d: number;
  /** Viral coefficient over VIRAL_WINDOW_DAYS. */
  viralK: number;
  /** Invites sent per user in the window — the "ask" half of k. */
  invitesPerUser: number;
  /** Fraction of invites that became qualified users — the "close" half of k. */
  inviteConversion: number;
  /** Retention: of users who signed up 7d ago, what share came back? */
  d1Retention: number;
  d7Retention: number;
  /** Signups by channel over the window. */
  byChannel: { channel: AcquisitionChannel; signups: number; qualified: number }[];
  /** Next milestone targets, for the dashboard's progress bars. */
  nextUserMilestone: number | null;
  nextConcurrentMilestone: number | null;
  /** ISO timestamp this snapshot was computed. */
  computedAt: string;
}
