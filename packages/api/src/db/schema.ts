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
} as const;

/**
 * Indexes for performance optimization
 */
export const INDEXES = [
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
