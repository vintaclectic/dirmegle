/**
 * SQLite Database Schema for Dirmegle API
 * Defines all tables and their creation SQL statements
 */

export const SCHEMA = {
  /**
   * Users table - Core user data
   */
  users: `
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL DEFAULT '',
      google_id TEXT UNIQUE,
      github_id TEXT UNIQUE,
      karma_xp INTEGER NOT NULL DEFAULT 0,
      tier TEXT NOT NULL DEFAULT 'newbie',
      avatar_url TEXT,
      bio TEXT DEFAULT '',
      sex TEXT DEFAULT NULL,
      country TEXT DEFAULT NULL,
      country_code TEXT DEFAULT NULL,
      social_links TEXT NOT NULL DEFAULT '{}',
      interests TEXT NOT NULL DEFAULT '[]',
      vibe_tags TEXT NOT NULL DEFAULT '[]',
      moderation_score INTEGER NOT NULL DEFAULT 100,
      cosmetics TEXT NOT NULL DEFAULT '{"badgeIds":[]}',
      stats TEXT NOT NULL DEFAULT '{"totalMatches":0,"totalTime":0,"positiveVotes":0,"negativeVotes":0,"gamesPlayed":0,"gamesWon":0,"reportsReceived":0,"reportsSubmitted":0}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_active_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `,

  /**
   * Sessions table - Active user sessions for JWT management
   */
  sessions: `
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Matches table - Match history and metadata
   */
  matches: `
    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'waiting',
      participants TEXT NOT NULL DEFAULT '[]',
      started_at TEXT,
      ended_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `,

  /**
   * Karma transactions table - XP gains and losses log
   */
  karma_transactions: `
    CREATE TABLE IF NOT EXISTS karma_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      amount INTEGER NOT NULL,
      reason TEXT NOT NULL,
      metadata TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Reports table - User reports for moderation
   */
  reports: `
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL,
      reported_id TEXT NOT NULL,
      match_id TEXT,
      reason TEXT NOT NULL,
      details TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (reported_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE SET NULL
    )
  `,

  /** Who refuses to be matched with whom. Enforced in both directions. */
  blocks: `
    CREATE TABLE IF NOT EXISTS blocks (
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (blocker_id, blocked_id),
      FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Notifications table - User notifications
   */
  notifications: `
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Shadowbans table - Temporary user restrictions
   */
  shadowbans: `
    CREATE TABLE IF NOT EXISTS shadowbans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Subscriptions table - the paid plan axis.
   *
   * Deliberately separate from users.tier: `tier` is earned karma standing and
   * can never be bought, `plan` is purchased reach/control and never confers
   * status. One row per user, upserted on every billing webhook.
   *
   * `status` mirrors the payment processor ('active' | 'canceled' | 'past_due'
   * | 'trialing'). Access is granted while status is active/trialing AND
   * current_period_end is in the future, so a failed webhook degrades to
   * "access expires naturally" rather than "free forever".
   */
  subscriptions: `
    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE,
      plan TEXT NOT NULL DEFAULT 'free',
      status TEXT NOT NULL DEFAULT 'active',
      interval TEXT NOT NULL DEFAULT 'monthly',
      provider TEXT NOT NULL DEFAULT 'stripe',
      provider_customer_id TEXT,
      provider_subscription_id TEXT,
      current_period_end TEXT,
      cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Daily streaks - the show-up loop.
   *
   * Rewards attendance, never spending. `last_claim_date` is a UTC date string
   * (YYYY-MM-DD) so a claim is idempotent per day regardless of clock skew.
   */
  streaks: `
    CREATE TABLE IF NOT EXISTS streaks (
      user_id TEXT PRIMARY KEY,
      current_streak INTEGER NOT NULL DEFAULT 0,
      longest_streak INTEGER NOT NULL DEFAULT 0,
      last_claim_date TEXT,
      last_claim_at TEXT,
      total_days INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Connection likes - one side of the reconnect loop.
   *
   * A user marks "I'd talk to them again" after a match. When both sides have
   * marked each other, a row lands in `connections`. Likes expire (see
   * RECONNECT.likeTtlHours) so a stale signal doesn't create a surprise
   * connection weeks later.
   */
  connection_likes: `
    CREATE TABLE IF NOT EXISTS connection_likes (
      id TEXT PRIMARY KEY,
      from_user_id TEXT NOT NULL,
      to_user_id TEXT NOT NULL,
      match_id TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (from_user_id, to_user_id),
      FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Connections - a mutual like. The reason someone comes back tomorrow.
   *
   * user_a_id / user_b_id are stored sorted so the pair is unique regardless
   * of who liked first, making the mutual check a single indexed lookup.
   */
  connections: `
    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      user_a_id TEXT NOT NULL,
      user_b_id TEXT NOT NULL,
      last_match_id TEXT,
      match_count INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_interacted_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_a_id, user_b_id),
      FOREIGN KEY (user_a_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (user_b_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Daily usage counters - enforces free-tier allowances server-side.
   *
   * Keyed by (user_id, date, kind) so each day's counter is its own row and
   * old rows can be pruned without touching live state. Client-side limits are
   * a courtesy; THIS table is the enforcement.
   */
  usage_counters: `
    CREATE TABLE IF NOT EXISTS usage_counters (
      user_id TEXT NOT NULL,
      date TEXT NOT NULL,
      kind TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, date, kind),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Referral codes - one per user, the shareable identity of an invite.
   *
   * Kept in its own table rather than a users column so a code can be rotated
   * (abuse, doxxing, a user simply wanting a new one) without ever touching
   * the user row, and so historical referral_events keep pointing at a stable
   * owner even after a rotation.
   */
  referral_codes: `
    CREATE TABLE IF NOT EXISTS referral_codes (
      code TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Referral events - one row per (inviter, invitee) pair, forever.
   *
   * `invitee_id` is UNIQUE: an account can be referred exactly once, ever.
   * That single constraint is what makes the whole system safe against the
   * most common attack (re-claiming the same invitee across many codes) and
   * it is enforced by the database rather than by application logic, so a
   * race between two concurrent claims cannot produce a double payout.
   *
   * Rows start `pending` and only become `qualified` once the invitee has
   * behaved like a real user (see REFERRAL_QUALIFICATION). Payout is recorded
   * on the row itself so a re-run of the qualifier can never pay twice.
   */
  referral_events: `
    CREATE TABLE IF NOT EXISTS referral_events (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      inviter_id TEXT NOT NULL,
      invitee_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      rejection_reason TEXT,
      fingerprint TEXT,
      inviter_days_awarded INTEGER NOT NULL DEFAULT 0,
      invitee_days_awarded INTEGER NOT NULL DEFAULT 0,
      qualified_at TEXT,
      paid_at TEXT,
      expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (inviter_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (invitee_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Referral day-grants - the audit ledger for granted plan time.
   *
   * Every day of free access ever granted is a row here. The subscriptions
   * table holds the *current* period end, but this ledger is why it has that
   * value. Without it, a support question ("why does this account have the
   * paid plan?") would be unanswerable, and a bug in the granting path would
   * be undetectable after the fact.
   */
  referral_grants: `
    CREATE TABLE IF NOT EXISTS referral_grants (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      referral_event_id TEXT,
      days INTEGER NOT NULL,
      role TEXT NOT NULL,
      granted_from TEXT NOT NULL,
      granted_until TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Referral attribution - a click that hasn't become a signup yet.
   *
   * Landing with ?ref=CODE writes here, keyed by an anonymous visitor id. On
   * registration the row is consumed and turned into a referral_event. Rows
   * are pruned after the attribution window; this table intentionally holds
   * NO personal data beyond a coarse fingerprint hash used for farm defense.
   */
  referral_attributions: `
    CREATE TABLE IF NOT EXISTS referral_attributions (
      visitor_id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      fingerprint TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    )
  `,

  /**
   * Concurrency samples - the ratchet.
   *
   * One row per minute holding "how many people were on DirMegle at this
   * instant". This is THE metric for a realtime two-sided product: cumulative
   * signups can look healthy while the room is empty, and only a concurrency
   * curve exposes that. Sampled rather than derived on demand because
   * `last_active_at` only tells you about NOW — without a stored history there
   * is no way to answer "when are our dead hours?", which is exactly the
   * question that decides when to post to social.
   *
   * `bucket` is a UTC 'YYYY-MM-DDTHH:MM' minute key and is UNIQUE, so a sampler
   * that fires twice (restart, overlapping cron) cannot double-count.
   */
  concurrency_samples: `
    CREATE TABLE IF NOT EXISTS concurrency_samples (
      bucket TEXT PRIMARY KEY,
      active INTEGER NOT NULL,
      in_match INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `,

  /**
   * Growth peaks - the high-water marks that must never regress.
   *
   * Stored rather than computed because "highest concurrent ever" must survive
   * the pruning of raw samples. `kind` is 'all_time' or a 'YYYY-MM-DD' date key
   * so today's peak and the all-time peak share one mechanism.
   */
  growth_peaks: `
    CREATE TABLE IF NOT EXISTS growth_peaks (
      kind TEXT PRIMARY KEY,
      value INTEGER NOT NULL DEFAULT 0,
      reached_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `,

  /**
   * Acquisition records - where each user actually came from.
   *
   * One row per user, written once at registration and never updated, because
   * first-touch attribution is the only kind that answers "was that Reddit post
   * worth it?". Last-touch would credit `direct` for everyone who bookmarked us.
   *
   * `channel` is constrained to the closed ACQUISITION_CHANNELS set at the
   * application layer (see normalizeChannel) so this table can never fill with
   * unusable free-text sources.
   */
  acquisition: `
    CREATE TABLE IF NOT EXISTS acquisition (
      user_id TEXT PRIMARY KEY,
      channel TEXT NOT NULL DEFAULT 'direct',
      campaign TEXT,
      referrer TEXT,
      landing_path TEXT,
      country_code TEXT,
      /** 1 once this user did something real (see growth.qualifyUser). */
      qualified INTEGER NOT NULL DEFAULT 0,
      qualified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Invite intents - the "ask" half of the viral coefficient.
   *
   * A referral_event only exists once someone *arrives*. To compute k we also
   * need the denominator: how many times a user actually tried to invite
   * somebody. Without this table, k is unknowable — you'd only see conversions
   * and never the attempts, so a broken share button would look identical to a
   * user base that simply never shares.
   */
  invite_intents: `
    CREATE TABLE IF NOT EXISTS invite_intents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      destination TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `,

  /**
   * Milestone log - which growth milestones have already been announced.
   *
   * Exists purely to make broadcasting idempotent. Crossing 1,000 users must
   * emit exactly ONE tweet candidate, ever — but the detector runs on every
   * sample, so without a durable record of "already fired" a restart would
   * re-announce every milestone in the ladder at once.
   */
  growth_milestones: `
    CREATE TABLE IF NOT EXISTS growth_milestones (
      id TEXT PRIMARY KEY,
      metric TEXT NOT NULL,
      threshold INTEGER NOT NULL,
      value_at_cross INTEGER NOT NULL,
      broadcast_uid TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `,

  /**
   * Funnel visitors — the conversion high-water mark, one row per visitor.
   *
   * WHY THIS TABLE EXISTS: `acquisition` only gets a row at registration, so
   * everyone who bounced before signing up — the overwhelming majority of all
   * traffic — was completely invisible. Without this table you cannot tell a
   * bad channel from a bad landing page, and those have opposite fixes.
   *
   * WHY ONE ROW PER VISITOR AND NOT AN EVENT LOG: we only ever ask "what is the
   * deepest step this visitor reached?", so we store exactly that and advance it
   * monotonically. The table is bounded by visitors instead of pageviews, and
   * every funnel question collapses to one indexed GROUP BY over `depth`.
   *
   * `depth` is denormalized from `step` on purpose: it makes the monotonic
   * upsert guard (`WHERE excluded.depth > funnel_visitors.depth`) a plain
   * integer comparison the index can serve, instead of an application-side
   * ordering lookup that would reintroduce a read-modify-write race.
   *
   * PRIVACY: no content, no peer identity, no fingerprint — a random
   * client-side token and a step number. Rows self-destruct after
   * FUNNEL_RETENTION_DAYS.
   */
  funnel_visitors: `
    CREATE TABLE IF NOT EXISTS funnel_visitors (
      visitor_id TEXT PRIMARY KEY,
      step TEXT NOT NULL,
      depth INTEGER NOT NULL DEFAULT 0,
      channel TEXT,
      campaign TEXT,
      landing_path TEXT,
      /** Set once the visitor registers, linking anonymous journey to account. */
      user_id TEXT,
      first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `,

  /**
   * Content plan — the trickle calendar's durable memory.
   *
   * The broadcast bridge could only speak in live statistics, which created a
   * cold-start deadlock: it needed the product to already be busy before it
   * would say anything, so at launch — precisely when marketing matters most —
   * it would stay silent forever.
   *
   * This table holds evergreen post angles that are true regardless of traffic,
   * plus the last time each was used, so the planner can rotate rather than
   * repeat. `last_used_at` is the whole point: an audience forgives a quiet
   * account and punishes a repetitive one.
   */
  content_plan: `
    CREATE TABLE IF NOT EXISTS content_plan (
      id TEXT PRIMARY KEY,
      /** Stable key from the shared content library, so code owns the copy. */
      angle_key TEXT NOT NULL UNIQUE,
      platform TEXT NOT NULL DEFAULT 'all',
      /** Higher runs first when several are eligible. */
      weight INTEGER NOT NULL DEFAULT 1,
      last_used_at TEXT,
      use_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `,
} as const;

/**
 * Indexes for performance optimization
 */
export const INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked_id)',
  // Users indexes
  'CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)',
  'CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)',
  'CREATE INDEX IF NOT EXISTS idx_users_karma_xp ON users(karma_xp DESC)',
  'CREATE INDEX IF NOT EXISTS idx_users_tier ON users(tier)',
  'CREATE INDEX IF NOT EXISTS idx_users_last_active ON users(last_active_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_users_country ON users(country)',
  'CREATE INDEX IF NOT EXISTS idx_users_sex ON users(sex)',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id) WHERE google_id IS NOT NULL',
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_github_id ON users(github_id) WHERE github_id IS NOT NULL',

  // Sessions indexes
  'CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)',

  // Matches indexes
  'CREATE INDEX IF NOT EXISTS idx_matches_status ON matches(status)',
  'CREATE INDEX IF NOT EXISTS idx_matches_mode ON matches(mode)',
  'CREATE INDEX IF NOT EXISTS idx_matches_created_at ON matches(created_at DESC)',

  // Karma transactions indexes
  'CREATE INDEX IF NOT EXISTS idx_karma_user_id ON karma_transactions(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_karma_created_at ON karma_transactions(created_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_karma_reason ON karma_transactions(reason)',

  // Reports indexes
  'CREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports(reporter_id)',
  'CREATE INDEX IF NOT EXISTS idx_reports_reported ON reports(reported_id)',
  'CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status)',
  'CREATE INDEX IF NOT EXISTS idx_reports_match ON reports(match_id)',

  // Notifications indexes
  'CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(user_id, read)',
  'CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC)',

  // Shadowbans indexes
  'CREATE INDEX IF NOT EXISTS idx_shadowbans_user_id ON shadowbans(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_shadowbans_expires_at ON shadowbans(expires_at)',

  // Subscriptions indexes — plan lookup is on the hot path of every match
  'CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status)',
  'CREATE INDEX IF NOT EXISTS idx_subscriptions_provider_sub ON subscriptions(provider_subscription_id)',
  'CREATE INDEX IF NOT EXISTS idx_subscriptions_period_end ON subscriptions(current_period_end)',

  // Connection likes indexes — the mutual-check lookup must be O(1)
  'CREATE INDEX IF NOT EXISTS idx_likes_from ON connection_likes(from_user_id)',
  'CREATE INDEX IF NOT EXISTS idx_likes_to ON connection_likes(to_user_id)',
  'CREATE INDEX IF NOT EXISTS idx_likes_pair ON connection_likes(from_user_id, to_user_id)',
  'CREATE INDEX IF NOT EXISTS idx_likes_expires ON connection_likes(expires_at)',

  // Connections indexes
  'CREATE INDEX IF NOT EXISTS idx_connections_a ON connections(user_a_id)',
  'CREATE INDEX IF NOT EXISTS idx_connections_b ON connections(user_b_id)',
  'CREATE INDEX IF NOT EXISTS idx_connections_recent ON connections(last_interacted_at DESC)',

  // Usage counter index — daily prune scans by date
  'CREATE INDEX IF NOT EXISTS idx_usage_date ON usage_counters(date)',

  // Referral codes — a user's own code is fetched on every dashboard load
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_referral_codes_user ON referral_codes(user_id) WHERE active = 1',

  // Referral events — the dashboard lists by inviter; the qualifier scans pending
  'CREATE INDEX IF NOT EXISTS idx_referral_events_inviter ON referral_events(inviter_id)',
  'CREATE INDEX IF NOT EXISTS idx_referral_events_status ON referral_events(status)',
  'CREATE INDEX IF NOT EXISTS idx_referral_events_fingerprint ON referral_events(fingerprint)',
  'CREATE INDEX IF NOT EXISTS idx_referral_events_qualified_at ON referral_events(qualified_at)',

  // Referral grants — audit lookups are always by user
  'CREATE INDEX IF NOT EXISTS idx_referral_grants_user ON referral_grants(user_id)',

  // Referral attributions — pruned by expiry
  'CREATE INDEX IF NOT EXISTS idx_referral_attr_expires ON referral_attributions(expires_at)',

  // Concurrency — the dashboard charts a time range; the pruner scans old rows
  'CREATE INDEX IF NOT EXISTS idx_concurrency_created ON concurrency_samples(created_at)',

  // Acquisition — the channel report groups by channel; cohorts scan by date
  'CREATE INDEX IF NOT EXISTS idx_acquisition_channel ON acquisition(channel)',
  'CREATE INDEX IF NOT EXISTS idx_acquisition_created ON acquisition(created_at)',

  // Invite intents — k is computed per-user over a trailing window
  'CREATE INDEX IF NOT EXISTS idx_invite_intents_user ON invite_intents(user_id)',
  'CREATE INDEX IF NOT EXISTS idx_invite_intents_created ON invite_intents(created_at)',

  // Milestones — "have we announced this yet?" must be a unique lookup
  'CREATE UNIQUE INDEX IF NOT EXISTS idx_growth_milestones_unique ON growth_milestones(metric, threshold)',

  // Funnel — every report is "GROUP BY depth over a date window", optionally
  // sliced by channel. These two indexes serve both shapes without a scan.
  'CREATE INDEX IF NOT EXISTS idx_funnel_seen_depth ON funnel_visitors(first_seen_at, depth)',
  'CREATE INDEX IF NOT EXISTS idx_funnel_channel ON funnel_visitors(channel, first_seen_at)',
  // Linking an account back to its anonymous journey.
  'CREATE INDEX IF NOT EXISTS idx_funnel_user ON funnel_visitors(user_id) WHERE user_id IS NOT NULL',

  // Content plan — the planner picks the least-recently-used eligible angle.
  'CREATE INDEX IF NOT EXISTS idx_content_plan_used ON content_plan(last_used_at)',
] as const;

/**
 * Type definitions for database rows
 */
export interface DbUser {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  google_id: string | null;
  github_id: string | null;
  karma_xp: number;
  tier: string;
  avatar_url: string | null;
  bio: string; // User biography
  sex: string | null;
  country: string | null;
  country_code: string | null;
  social_links: string; // JSON object with social media links
  interests: string; // JSON array
  vibe_tags: string; // JSON array
  moderation_score: number;
  cosmetics: string; // JSON object
  stats: string; // JSON object
  created_at: string;
  last_active_at: string;
}

export interface DbSession {
  id: string;
  user_id: string;
  token: string;
  expires_at: string;
  created_at: string;
}

export interface DbMatch {
  id: string;
  mode: string;
  status: string;
  participants: string; // JSON array
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface DbKarmaTransaction {
  id: string;
  user_id: string;
  amount: number;
  reason: string;
  metadata: string | null; // JSON object
  created_at: string;
}

export interface DbReport {
  id: string;
  reporter_id: string;
  reported_id: string;
  match_id: string | null;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
}

export interface DbNotification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  metadata: string | null;
  read: number;
  created_at: string;
}

export interface DbShadowban {
  id: string;
  user_id: string;
  reason: string;
  expires_at: string;
  created_at: string;
}

export interface DbSubscription {
  id: string;
  user_id: string;
  plan: string;
  status: string;
  interval: string;
  provider: string;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  current_period_end: string | null;
  cancel_at_period_end: number;
  created_at: string;
  updated_at: string;
}

export interface DbStreak {
  user_id: string;
  current_streak: number;
  longest_streak: number;
  last_claim_date: string | null;
  last_claim_at: string | null;
  total_days: number;
}

export interface DbConnectionLike {
  id: string;
  from_user_id: string;
  to_user_id: string;
  match_id: string | null;
  expires_at: string;
  created_at: string;
}

export interface DbConnection {
  id: string;
  user_a_id: string;
  user_b_id: string;
  last_match_id: string | null;
  match_count: number;
  created_at: string;
  last_interacted_at: string;
}

export interface DbUsageCounter {
  user_id: string;
  date: string;
  kind: string;
  count: number;
}

export interface DbReferralCode {
  code: string;
  user_id: string;
  active: number;
  created_at: string;
}

export interface DbReferralEvent {
  id: string;
  code: string;
  inviter_id: string;
  invitee_id: string;
  status: 'pending' | 'qualified' | 'rejected' | 'expired';
  rejection_reason: string | null;
  fingerprint: string | null;
  inviter_days_awarded: number;
  invitee_days_awarded: number;
  qualified_at: string | null;
  paid_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface DbReferralGrant {
  id: string;
  user_id: string;
  referral_event_id: string | null;
  days: number;
  /** 'inviter' | 'invitee' — which side of the referral earned this. */
  role: string;
  granted_from: string;
  granted_until: string;
  created_at: string;
}

export interface DbReferralAttribution {
  visitor_id: string;
  code: string;
  fingerprint: string | null;
  created_at: string;
  expires_at: string;
}

export interface DbConcurrencySample {
  /** UTC minute key 'YYYY-MM-DDTHH:MM'. */
  bucket: string;
  active: number;
  in_match: number;
  created_at: string;
}

export interface DbGrowthPeak {
  /** 'all_time' or a 'YYYY-MM-DD' date key. */
  kind: string;
  value: number;
  reached_at: string;
}

export interface DbAcquisition {
  user_id: string;
  channel: string;
  campaign: string | null;
  referrer: string | null;
  landing_path: string | null;
  country_code: string | null;
  qualified: number;
  qualified_at: string | null;
  created_at: string;
}

export interface DbInviteIntent {
  id: string;
  user_id: string;
  destination: string;
  created_at: string;
}

export interface DbGrowthMilestone {
  id: string;
  metric: string;
  threshold: number;
  value_at_cross: number;
  broadcast_uid: string | null;
  created_at: string;
}
