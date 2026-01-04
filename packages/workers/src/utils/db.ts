import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

/**
 * Database connection for workers
 * Connects to the shared SQLite database used by the API
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Database path - assumes database is in packages/api/data/
const DB_PATH = process.env.DB_PATH || join(__dirname, '../../../api/data/dirmegle.db');

let db: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH, {
      verbose: process.env.NODE_ENV === 'development' ? console.log : undefined,
    });

    // Enable WAL mode for better concurrent access
    db.pragma('journal_mode = WAL');
    db.pragma('busy_timeout = 5000');
    db.pragma('synchronous = NORMAL');
    db.pragma('cache_size = 10000');
    db.pragma('foreign_keys = ON');

    console.log(`[Database] Connected to ${DB_PATH}`);
  }

  return db;
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
    console.log('[Database] Connection closed');
  }
}

/**
 * Run a database operation with automatic error handling
 */
export function runQuery<T>(
  operation: (db: Database.Database) => T
): T {
  const database = getDatabase();
  try {
    return operation(database);
  } catch (error) {
    console.error('[Database] Query error:', error);
    throw error;
  }
}

/**
 * Run multiple operations in a transaction
 */
export function runTransaction<T>(
  operation: (db: Database.Database) => T
): T {
  const database = getDatabase();
  const transaction = database.transaction(() => operation(database));
  return transaction();
}

/**
 * Check if a user exists
 */
export function userExists(userId: string): boolean {
  const db = getDatabase();
  const row = db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId);
  return !!row;
}

/**
 * Get user's current karma XP
 */
export function getUserKarmaXP(userId: string): number {
  const db = getDatabase();
  const row = db.prepare('SELECT karma_xp FROM users WHERE id = ?').get(userId) as { karma_xp: number } | undefined;
  return row?.karma_xp ?? 0;
}

/**
 * Update user's karma XP
 */
export function updateUserKarmaXP(userId: string, newXP: number): void {
  const db = getDatabase();
  db.prepare('UPDATE users SET karma_xp = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(newXP, userId);
}

/**
 * Update user tier
 */
export function updateUserTier(userId: string, tier: string): void {
  const db = getDatabase();
  db.prepare('UPDATE users SET tier = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(tier, userId);
}

/**
 * Record a karma transaction
 */
export function recordKarmaTransaction(
  id: string,
  userId: string,
  amount: number,
  reason: string,
  metadata?: string
): void {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO karma_transactions (id, user_id, amount, reason, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(id, userId, amount, reason, metadata ?? null);
}

/**
 * Get user stats
 */
export function getUserStats(userId: string): {
  totalMatches: number;
  totalTime: number;
  positiveVotes: number;
  negativeVotes: number;
  gamesPlayed: number;
  gamesWon: number;
  reportsReceived: number;
  reportsSubmitted: number;
} | null {
  const db = getDatabase();
  const row = db.prepare(`
    SELECT
      total_matches as totalMatches,
      total_time as totalTime,
      positive_votes as positiveVotes,
      negative_votes as negativeVotes,
      games_played as gamesPlayed,
      games_won as gamesWon,
      reports_received as reportsReceived,
      reports_submitted as reportsSubmitted
    FROM user_stats
    WHERE user_id = ?
  `).get(userId) as any;

  return row ?? null;
}

/**
 * Update user stats
 */
export function updateUserStats(
  userId: string,
  updates: Partial<{
    totalMatches: number;
    totalTime: number;
    positiveVotes: number;
    negativeVotes: number;
    gamesPlayed: number;
    gamesWon: number;
    reportsReceived: number;
    reportsSubmitted: number;
  }>
): void {
  const db = getDatabase();
  const fields: string[] = [];
  const values: (string | number)[] = [];

  if (updates.totalMatches !== undefined) {
    fields.push('total_matches = total_matches + ?');
    values.push(updates.totalMatches);
  }
  if (updates.totalTime !== undefined) {
    fields.push('total_time = total_time + ?');
    values.push(updates.totalTime);
  }
  if (updates.positiveVotes !== undefined) {
    fields.push('positive_votes = positive_votes + ?');
    values.push(updates.positiveVotes);
  }
  if (updates.negativeVotes !== undefined) {
    fields.push('negative_votes = negative_votes + ?');
    values.push(updates.negativeVotes);
  }
  if (updates.gamesPlayed !== undefined) {
    fields.push('games_played = games_played + ?');
    values.push(updates.gamesPlayed);
  }
  if (updates.gamesWon !== undefined) {
    fields.push('games_won = games_won + ?');
    values.push(updates.gamesWon);
  }
  if (updates.reportsReceived !== undefined) {
    fields.push('reports_received = reports_received + ?');
    values.push(updates.reportsReceived);
  }
  if (updates.reportsSubmitted !== undefined) {
    fields.push('reports_submitted = reports_submitted + ?');
    values.push(updates.reportsSubmitted);
  }

  if (fields.length > 0) {
    values.push(userId);
    db.prepare(`UPDATE user_stats SET ${fields.join(', ')} WHERE user_id = ?`).run(...values);
  }
}

/**
 * Get user's moderation score
 */
export function getUserModerationScore(userId: string): number {
  const db = getDatabase();
  const row = db.prepare('SELECT moderation_score FROM users WHERE id = ?').get(userId) as { moderation_score: number } | undefined;
  return row?.moderation_score ?? 100;
}

/**
 * Update user's moderation score
 */
export function updateUserModerationScore(userId: string, score: number): void {
  const db = getDatabase();
  const clampedScore = Math.max(0, Math.min(100, score));
  db.prepare('UPDATE users SET moderation_score = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(clampedScore, userId);
}

/**
 * Record a report
 */
export function recordReport(
  id: string,
  reporterId: string,
  reportedUserId: string,
  matchId: string,
  reason: string,
  description?: string
): void {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO reports (id, reporter_id, reported_user_id, match_id, reason, description, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP)
  `).run(id, reporterId, reportedUserId, matchId, reason, description ?? null);
}

/**
 * Get recent report count for a user
 */
export function getRecentReportCount(userId: string, hoursBack: number = 24): number {
  const db = getDatabase();
  const row = db.prepare(`
    SELECT COUNT(*) as count
    FROM reports
    WHERE reported_user_id = ?
    AND created_at > datetime('now', '-' || ? || ' hours')
  `).get(userId, hoursBack) as { count: number };
  return row.count;
}

/**
 * Shadowban a user
 */
export function shadowbanUser(userId: string, reason: string, durationHours: number): void {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO shadowbans (user_id, reason, expires_at, created_at)
    VALUES (?, ?, datetime('now', '+' || ? || ' hours'), CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      reason = excluded.reason,
      expires_at = excluded.expires_at
  `).run(userId, reason, durationHours);
}

/**
 * Check if user is shadowbanned
 */
export function isUserShadowbanned(userId: string): boolean {
  const db = getDatabase();
  const row = db.prepare(`
    SELECT 1 FROM shadowbans
    WHERE user_id = ?
    AND expires_at > datetime('now')
  `).get(userId);
  return !!row;
}

/**
 * Record match history entry
 */
export function recordMatchHistory(
  id: string,
  userId: string,
  matchId: string,
  mode: string,
  duration: number,
  xpEarned: number,
  outcome: string
): void {
  const db = getDatabase();
  db.prepare(`
    INSERT INTO match_history (id, user_id, match_id, mode, duration, xp_earned, outcome, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(id, userId, matchId, mode, duration, xpEarned, outcome);
}

/**
 * Get user's skip rate (last N matches)
 */
export function getUserSkipRate(userId: string, lastNMatches: number = 20): number {
  const db = getDatabase();
  const rows = db.prepare(`
    SELECT outcome FROM match_history
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `).all(userId, lastNMatches) as { outcome: string }[];

  if (rows.length === 0) return 0;

  const skips = rows.filter(r => r.outcome === 'skipped').length;
  return skips / rows.length;
}

/**
 * Clean expired sessions
 */
export function cleanExpiredSessions(): number {
  const db = getDatabase();
  const result = db.prepare(`
    DELETE FROM sessions
    WHERE expires_at < datetime('now')
  `).run();
  return result.changes;
}

/**
 * Clean old match data
 */
export function cleanOldMatchData(daysOld: number = 30): number {
  const db = getDatabase();
  const result = db.prepare(`
    DELETE FROM matches
    WHERE ended_at < datetime('now', '-' || ? || ' days')
  `).run(daysOld);
  return result.changes;
}

/**
 * Archive old karma transactions
 */
export function archiveOldKarmaTransactions(daysOld: number = 90): number {
  const db = getDatabase();

  // Move to archive table
  db.prepare(`
    INSERT INTO karma_transactions_archive
    SELECT * FROM karma_transactions
    WHERE created_at < datetime('now', '-' || ? || ' days')
  `).run(daysOld);

  // Delete from main table
  const result = db.prepare(`
    DELETE FROM karma_transactions
    WHERE created_at < datetime('now', '-' || ? || ' days')
  `).run(daysOld);

  return result.changes;
}

export { Database };
