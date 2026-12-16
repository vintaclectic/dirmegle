/**
 * Reports, blocks and suspensions. SQLite is the source of truth; signaling
 * asks here before anyone is queued, so a ban takes effect on the next match.
 *
 * Suspension rules (deliberately simple enough to explain to a user):
 *   - "underage" or "threats": one report pauses the account for 72h while the
 *     owner reviews it.
 *   - anything serious (nudity, harassment, hate): three DIFFERENT people inside
 *     24h pauses it for 72h.
 *   - everything else only queues for review.
 * Nobody is banned permanently by a report alone; that is an owner action.
 */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { getDatabase } from '../db/index.js';

export const REPORT_REASONS = [
  'harassment', 'inappropriate_content', 'hate_speech', 'spam', 'impersonation',
  'underage', 'threats', 'audio_issues', 'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

const CRITICAL = new Set<string>(['underage', 'threats']);
const SERIOUS = ['underage', 'threats', 'inappropriate_content', 'harassment', 'hate_speech'];
const SERIOUS_REPORTERS = 3;
const REVIEW_HOLD_HOURS = 72;
/** One person cannot spam reports, and their 11th of the day suspends nobody. */
export const MAX_REPORTS_PER_DAY = 10;
const FOREVER = '9999-12-31 23:59:59';

export interface SafetyStatus {
  exists: boolean;
  suspendedUntil: string | null;
  permanent: boolean;
  blocked: string[];
}

export function safetyStatus(userId: string): SafetyStatus {
  const db = getDatabase();
  const exists = !!db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId);
  const row = db
    .prepare(`SELECT MAX(expires_at) AS until FROM shadowbans WHERE user_id = ? AND expires_at > datetime('now')`)
    .get(userId) as { until: string | null };
  const blocked = db
    .prepare(`SELECT blocked_id AS id FROM blocks WHERE blocker_id = ?
              UNION SELECT blocker_id AS id FROM blocks WHERE blocked_id = ?`)
    .all(userId, userId) as { id: string }[];
  return {
    exists,
    suspendedUntil: row.until,
    permanent: row.until === FOREVER,
    blocked: blocked.map((b) => b.id),
  };
}

function suspend(userId: string, reason: string, hours: number | null): void {
  const db = getDatabase();
  const expires = hours === null
    ? FOREVER
    : (db.prepare(`SELECT datetime('now', ?) AS t`).get(`+${hours} hours`) as { t: string }).t;
  db.prepare('INSERT INTO shadowbans (id, user_id, reason, expires_at) VALUES (?, ?, ?, ?)')
    .run(randomUUID(), userId, reason, expires);
}

export interface FileReportResult {
  status: 'recorded' | 'duplicate' | 'limited' | 'unknown_user';
  suspended: boolean;
}

export function fileReport(input: {
  reporterId: string;
  reportedId: string;
  matchId: string | null;
  reason: ReportReason;
  details?: string;
  block: boolean;
}): FileReportResult {
  const db = getDatabase();
  const { reporterId, reportedId, reason } = input;
  const known = db.prepare('SELECT COUNT(*) AS n FROM users WHERE id IN (?, ?)').get(reporterId, reportedId) as { n: number };
  if (reporterId === reportedId || known.n !== 2) return { status: 'unknown_user', suspended: false };

  const result = db.transaction((): FileReportResult => {
    // A block always sticks, even when the report itself is over the limit:
    // nobody should be forced back into a room with someone they blocked.
    if (input.block) {
      db.prepare('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?, ?)').run(reporterId, reportedId);
    }
    const dup = db.prepare(
      `SELECT 1 FROM reports WHERE reporter_id = ? AND reported_id = ? AND reason = ? AND created_at > datetime('now', '-1 day')`
    ).get(reporterId, reportedId, reason);
    if (dup) return { status: 'duplicate', suspended: false };
    const today = db.prepare(
      `SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ? AND created_at > datetime('now', '-1 day')`
    ).get(reporterId) as { n: number };
    if (today.n >= MAX_REPORTS_PER_DAY) return { status: 'limited', suspended: false };

    // matches rows are written best-effort, so only reference one that exists.
    const matchId = input.matchId && db.prepare('SELECT 1 FROM matches WHERE id = ?').get(input.matchId) ? input.matchId : null;
    db.prepare('INSERT INTO reports (id, reporter_id, reported_id, match_id, reason, details) VALUES (?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), reporterId, reportedId, matchId, reason, input.details?.slice(0, 500) || null);

    let hold = CRITICAL.has(reason);
    if (!hold && SERIOUS.includes(reason)) {
      const people = db.prepare(
        `SELECT COUNT(DISTINCT reporter_id) AS n FROM reports
         WHERE reported_id = ? AND status = 'pending' AND created_at > datetime('now', '-1 day')
           AND reason IN (${SERIOUS.map(() => '?').join(',')})`
      ).get(reportedId, ...SERIOUS) as { n: number };
      hold = people.n >= SERIOUS_REPORTERS;
    }
    if (hold && !safetyStatus(reportedId).suspendedUntil) suspend(reportedId, `review:${reason}`, REVIEW_HOLD_HOURS);
    return { status: 'recorded', suspended: hold };
  })();

  if (result.status === 'recorded') alertOwner(reason, result.suspended);
  return result;
}

/** Tell the owner. Carries no usernames or report text: it leaves the server. */
let lastRoutineAlert = 0;
function alertOwner(reason: string, suspended: boolean): void {
  const script = process.env.MODERATION_ALERT_SCRIPT;
  if (!script) return;
  // Routine reports alert at most hourly; a suspension always alerts.
  if (!suspended && Date.now() - lastRoutineAlert < 3600_000) return;
  if (!suspended) lastRoutineAlert = Date.now();
  const text = `New DirMegle report: ${reason.replace(/_/g, ' ')}. ` +
    (suspended ? 'The account is paused for 72 hours until you review it. ' : '') +
    'Review: https://dirmegle.com/moderation';
  execFile(process.execPath, [script, text, '--title', 'DirMegle report'], { timeout: 15_000 }, (err) => {
    if (err) console.error('[safety] owner alert failed:', err.message);
  });
}

export function listReports(): unknown[] {
  return getDatabase().prepare(
    `SELECT r.reported_id AS userId, u.username, COUNT(*) AS reports,
            COUNT(DISTINCT r.reporter_id) AS people, MAX(r.created_at) AS latest,
            json_group_array(json_object('reason', r.reason, 'details', r.details, 'at', r.created_at)) AS items,
            (SELECT MAX(expires_at) FROM shadowbans s WHERE s.user_id = r.reported_id AND s.expires_at > datetime('now')) AS suspendedUntil
     FROM reports r JOIN users u ON u.id = r.reported_id
     WHERE r.status = 'pending' GROUP BY r.reported_id
     ORDER BY MAX(r.reason IN ('underage','threats')) DESC, latest DESC LIMIT 100`
  ).all().map((r) => ({ ...(r as object), items: JSON.parse((r as { items: string }).items) }));
}

export function listBanned(): unknown[] {
  return getDatabase().prepare(
    `SELECT s.user_id AS userId, u.username, MAX(s.expires_at) AS suspendedUntil
     FROM shadowbans s JOIN users u ON u.id = s.user_id
     WHERE s.expires_at > datetime('now')
       AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reported_id = s.user_id AND r.status = 'pending')
     GROUP BY s.user_id ORDER BY MAX(s.created_at) DESC LIMIT 100`
  ).all();
}

/** clear: not a violation, lift any hold. week / ban: suspend and close the reports. */
export function moderate(userId: string, action: 'clear' | 'week' | 'ban'): boolean {
  const db = getDatabase();
  if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId)) return false;
  db.transaction(() => {
    db.prepare('DELETE FROM shadowbans WHERE user_id = ?').run(userId);
    if (action !== 'clear') suspend(userId, `owner:${action}`, action === 'ban' ? null : 24 * 7);
    db.prepare(`UPDATE reports SET status = ? WHERE reported_id = ? AND status = 'pending'`)
      .run(action === 'clear' ? 'dismissed' : 'actioned', userId);
  })();
  return true;
}
