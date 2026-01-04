import { Worker, type Job } from 'bullmq';
import { createRedisConnection } from '../utils/redis.js';
import {
  cleanExpiredSessions,
  cleanOldMatchData,
  archiveOldKarmaTransactions,
  getDatabase,
} from '../utils/db.js';
import type { CleanupJobData } from '../queues/index.js';

/**
 * Cleanup Worker - Scheduled cleanup tasks
 *
 * Responsibilities:
 * - Remove expired sessions
 * - Clean old match data (>30 days)
 * - Archive old karma transactions (>90 days)
 * - General database maintenance
 */

// Default retention periods
const RETENTION = {
  SESSIONS: 0, // Expired sessions are cleaned immediately
  MATCHES: 30, // Days to keep match data
  KARMA: 90, // Days before archiving karma transactions
};

const PROCESSED_JOBS_TTL = 60 * 1000; // 1 minute for cleanup jobs (allow frequent runs)
const processedJobs = new Map<string, number>();

function isJobProcessed(idempotencyKey: string): boolean {
  const processedAt = processedJobs.get(idempotencyKey);
  if (!processedAt) return false;
  if (Date.now() - processedAt > PROCESSED_JOBS_TTL) {
    processedJobs.delete(idempotencyKey);
    return false;
  }
  return true;
}

function markJobProcessed(idempotencyKey: string): void {
  processedJobs.set(idempotencyKey, Date.now());
  // Cleanup old entries periodically
  if (processedJobs.size > 100) {
    const now = Date.now();
    for (const [key, time] of processedJobs.entries()) {
      if (now - time > PROCESSED_JOBS_TTL) {
        processedJobs.delete(key);
      }
    }
  }
}

/**
 * Clean expired sessions
 */
function runSessionCleanup(): { deleted: number } {
  try {
    const deleted = cleanExpiredSessions();
    console.log(`[CleanupWorker] Cleaned ${deleted} expired sessions`);
    return { deleted };
  } catch (error) {
    console.error('[CleanupWorker] Error cleaning sessions:', error);
    throw error;
  }
}

/**
 * Clean old match data
 */
function runMatchCleanup(daysToKeep: number = RETENTION.MATCHES): { deleted: number } {
  try {
    const deleted = cleanOldMatchData(daysToKeep);
    console.log(`[CleanupWorker] Cleaned ${deleted} old matches (>${daysToKeep} days)`);
    return { deleted };
  } catch (error) {
    console.error('[CleanupWorker] Error cleaning matches:', error);
    throw error;
  }
}

/**
 * Archive old karma transactions
 */
function runKarmaArchive(daysToKeep: number = RETENTION.KARMA): { archived: number } {
  try {
    const archived = archiveOldKarmaTransactions(daysToKeep);
    console.log(`[CleanupWorker] Archived ${archived} old karma transactions (>${daysToKeep} days)`);
    return { archived };
  } catch (error) {
    console.error('[CleanupWorker] Error archiving karma:', error);
    throw error;
  }
}

/**
 * Run database optimization (VACUUM, ANALYZE)
 */
function runDatabaseOptimization(): void {
  try {
    const db = getDatabase();

    // Run ANALYZE to update statistics
    db.exec('ANALYZE');
    console.log('[CleanupWorker] Database ANALYZE completed');

    // Note: VACUUM cannot run inside a transaction and can be slow
    // Only run during off-peak hours (scheduled jobs handle this)
  } catch (error) {
    console.error('[CleanupWorker] Error optimizing database:', error);
    throw error;
  }
}

/**
 * Clean old notifications (if table exists)
 */
function cleanOldNotifications(daysToKeep: number = 30): { deleted: number } {
  try {
    const db = getDatabase();

    // Check if notifications table exists
    const tableExists = db.prepare(`
      SELECT name FROM sqlite_master
      WHERE type='table' AND name='notifications'
    `).get();

    if (!tableExists) {
      return { deleted: 0 };
    }

    const result = db.prepare(`
      DELETE FROM notifications
      WHERE created_at < datetime('now', '-' || ? || ' days')
      AND read = 1
    `).run(daysToKeep);

    console.log(`[CleanupWorker] Cleaned ${result.changes} old read notifications`);
    return { deleted: result.changes };
  } catch (error) {
    console.error('[CleanupWorker] Error cleaning notifications:', error);
    return { deleted: 0 }; // Non-critical, don't throw
  }
}

/**
 * Clean expired shadowbans
 */
function cleanExpiredShadowbans(): { deleted: number } {
  try {
    const db = getDatabase();

    const result = db.prepare(`
      DELETE FROM shadowbans
      WHERE expires_at < datetime('now')
    `).run();

    console.log(`[CleanupWorker] Cleaned ${result.changes} expired shadowbans`);
    return { deleted: result.changes };
  } catch (error) {
    console.error('[CleanupWorker] Error cleaning shadowbans:', error);
    return { deleted: 0 }; // Non-critical
  }
}

/**
 * Process cleanup task
 */
async function processCleanup(job: Job<CleanupJobData>): Promise<{
  success: boolean;
  taskType: string;
  results: Record<string, number>;
  duration: number;
}> {
  const { taskType, daysToKeep, idempotencyKey } = job.data;
  const startTime = Date.now();

  console.log(`[CleanupWorker] Starting ${taskType} cleanup task`);

  // Idempotency check (short TTL for cleanup)
  if (isJobProcessed(idempotencyKey)) {
    console.log(`[CleanupWorker] Job ${idempotencyKey} recently processed, skipping`);
    return {
      success: true,
      taskType,
      results: {},
      duration: 0,
    };
  }

  try {
    const results: Record<string, number> = {};

    switch (taskType) {
      case 'expired_sessions': {
        const { deleted } = runSessionCleanup();
        results.sessions_deleted = deleted;

        // Also clean expired shadowbans while we're at it
        const { deleted: shadowbansDeleted } = cleanExpiredShadowbans();
        results.shadowbans_deleted = shadowbansDeleted;
        break;
      }

      case 'old_matches': {
        const { deleted } = runMatchCleanup(daysToKeep ?? RETENTION.MATCHES);
        results.matches_deleted = deleted;
        break;
      }

      case 'old_karma': {
        const { archived } = runKarmaArchive(daysToKeep ?? RETENTION.KARMA);
        results.karma_archived = archived;
        break;
      }

      case 'full_cleanup': {
        // Run all cleanup tasks
        const sessionResult = runSessionCleanup();
        results.sessions_deleted = sessionResult.deleted;

        const matchResult = runMatchCleanup(daysToKeep ?? RETENTION.MATCHES);
        results.matches_deleted = matchResult.deleted;

        const karmaResult = runKarmaArchive(daysToKeep ?? RETENTION.KARMA);
        results.karma_archived = karmaResult.archived;

        const notifResult = cleanOldNotifications(30);
        results.notifications_deleted = notifResult.deleted;

        const shadowbanResult = cleanExpiredShadowbans();
        results.shadowbans_deleted = shadowbanResult.deleted;

        // Run database optimization last
        runDatabaseOptimization();
        results.database_optimized = 1;
        break;
      }

      default:
        console.warn(`[CleanupWorker] Unknown task type: ${taskType}`);
    }

    markJobProcessed(idempotencyKey);

    const duration = Date.now() - startTime;
    console.log(
      `[CleanupWorker] Completed ${taskType} in ${duration}ms:`,
      JSON.stringify(results)
    );

    return {
      success: true,
      taskType,
      results,
      duration,
    };
  } catch (error) {
    console.error(`[CleanupWorker] Error processing cleanup job ${job.id}:`, error);
    throw error;
  }
}

/**
 * Create and start the cleanup worker
 */
export function createCleanupWorker(): Worker<CleanupJobData> {
  const worker = new Worker<CleanupJobData>(
    'cleanup',
    processCleanup,
    {
      connection: createRedisConnection(),
      concurrency: 1, // Only one cleanup job at a time
      limiter: {
        max: 1,
        duration: 1000, // Max 1 job per second
      },
    }
  );

  worker.on('completed', (job, result) => {
    console.log(
      `[CleanupWorker] Job ${job.id} completed in ${result.duration}ms`
    );
  });

  worker.on('failed', (job, err) => {
    console.error(`[CleanupWorker] Job ${job?.id} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[CleanupWorker] Worker error:', err);
  });

  worker.on('stalled', (jobId) => {
    console.warn(`[CleanupWorker] Job ${jobId} stalled`);
  });

  console.log('[CleanupWorker] Worker started');

  return worker;
}

export { processCleanup, RETENTION };
