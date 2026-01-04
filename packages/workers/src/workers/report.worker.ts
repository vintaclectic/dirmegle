import { Worker, type Job } from 'bullmq';
import { createRedisConnection } from '../utils/redis.js';
import {
  recordReport,
  getRecentReportCount,
  shadowbanUser,
  updateUserStats,
  updateUserModerationScore,
  getUserModerationScore,
  runTransaction,
} from '../utils/db.js';
import { KARMA_PENALTIES } from '@dirmegle/shared';
import type { ReportJobData } from '../queues/index.js';
import { addKarmaJob, addModerationJob, addNotificationJob } from '../queues/index.js';

/**
 * Report Worker - Processes user reports
 *
 * Responsibilities:
 * - Store the report
 * - Check report count for the reported user
 * - Apply penalties if threshold reached
 * - Auto-shadowban logic for repeat offenders
 */

// Report thresholds and penalties
const REPORT_THRESHOLDS = {
  WARNING: 3, // Reports in 24 hours before warning
  KARMA_PENALTY: 5, // Reports before karma penalty
  TEMP_SHADOWBAN: 8, // Reports before temporary shadowban (1 hour)
  EXTENDED_SHADOWBAN: 12, // Reports before extended shadowban (24 hours)
  SEVERE_SHADOWBAN: 20, // Reports before severe shadowban (7 days)
};

const SHADOWBAN_DURATIONS = {
  TEMP: 1, // 1 hour
  EXTENDED: 24, // 24 hours
  SEVERE: 168, // 7 days (168 hours)
};

// Severity weights for different report reasons
const REPORT_SEVERITY: Record<ReportJobData['reason'], number> = {
  harassment: 2.0,
  inappropriate_content: 1.5,
  spam: 1.0,
  cheating: 1.5,
  other: 0.5,
};

const PROCESSED_JOBS_TTL = 24 * 60 * 60 * 1000;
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
  if (processedJobs.size > 10000) {
    const now = Date.now();
    for (const [key, time] of processedJobs.entries()) {
      if (now - time > PROCESSED_JOBS_TTL) {
        processedJobs.delete(key);
      }
    }
  }
}

/**
 * Calculate weighted report count based on severity
 */
function calculateWeightedReportCount(
  baseCount: number,
  currentReportSeverity: number
): number {
  // Weight the current report by its severity
  return baseCount + (currentReportSeverity - 1);
}

/**
 * Determine the appropriate action based on report count
 */
function determineAction(weightedCount: number): {
  action: 'none' | 'warning' | 'karma_penalty' | 'temp_shadowban' | 'extended_shadowban' | 'severe_shadowban';
  shadowbanDuration?: number;
} {
  if (weightedCount >= REPORT_THRESHOLDS.SEVERE_SHADOWBAN) {
    return { action: 'severe_shadowban', shadowbanDuration: SHADOWBAN_DURATIONS.SEVERE };
  }
  if (weightedCount >= REPORT_THRESHOLDS.EXTENDED_SHADOWBAN) {
    return { action: 'extended_shadowban', shadowbanDuration: SHADOWBAN_DURATIONS.EXTENDED };
  }
  if (weightedCount >= REPORT_THRESHOLDS.TEMP_SHADOWBAN) {
    return { action: 'temp_shadowban', shadowbanDuration: SHADOWBAN_DURATIONS.TEMP };
  }
  if (weightedCount >= REPORT_THRESHOLDS.KARMA_PENALTY) {
    return { action: 'karma_penalty' };
  }
  if (weightedCount >= REPORT_THRESHOLDS.WARNING) {
    return { action: 'warning' };
  }
  return { action: 'none' };
}

/**
 * Process a user report
 */
async function processReport(job: Job<ReportJobData>): Promise<{
  success: boolean;
  reportId: string;
  action: string;
  reportCount: number;
  shadowbanned: boolean;
  shadowbanDuration?: number;
}> {
  const { reportId, reporterId, reportedUserId, matchId, reason, description, idempotencyKey } = job.data;

  console.log(`[ReportWorker] Processing report ${reportId} against user ${reportedUserId}`);

  // Idempotency check
  if (isJobProcessed(idempotencyKey)) {
    console.log(`[ReportWorker] Job ${idempotencyKey} already processed, skipping`);
    return {
      success: true,
      reportId,
      action: 'skipped',
      reportCount: 0,
      shadowbanned: false,
    };
  }

  try {
    // Store the report and update stats
    runTransaction((db) => {
      // Record the report
      recordReport(reportId, reporterId, reportedUserId, matchId, reason, description);

      // Update reporter's stats
      updateUserStats(reporterId, { reportsSubmitted: 1 });

      // Update reported user's stats
      updateUserStats(reportedUserId, { reportsReceived: 1 });
    });

    // Get recent report count for the reported user
    const recentReportCount = getRecentReportCount(reportedUserId, 24);
    const severity = REPORT_SEVERITY[reason];
    const weightedCount = calculateWeightedReportCount(recentReportCount, severity);

    // Determine action
    const { action, shadowbanDuration } = determineAction(weightedCount);

    console.log(
      `[ReportWorker] User ${reportedUserId} has ${recentReportCount} reports ` +
      `(weighted: ${weightedCount.toFixed(1)}), action: ${action}`
    );

    let shadowbanned = false;

    // Execute action
    switch (action) {
      case 'warning':
        // Send warning notification
        await addNotificationJob({
          userId: reportedUserId,
          type: 'penalty',
          title: 'Behavior Warning',
          message: 'You have received multiple reports. Please review our community guidelines.',
          metadata: { reportCount: recentReportCount },
        });
        break;

      case 'karma_penalty':
        // Apply karma penalty
        await addKarmaJob({
          userId: reportedUserId,
          amount: KARMA_PENALTIES.report_received,
          reason: 'report_received',
          metadata: { reportId, reportReason: reason },
        });

        // Decrease moderation score
        const currentScore = getUserModerationScore(reportedUserId);
        updateUserModerationScore(reportedUserId, currentScore - 10);

        await addNotificationJob({
          userId: reportedUserId,
          type: 'penalty',
          title: 'Karma Penalty Applied',
          message: 'Due to multiple reports, your karma has been reduced.',
          metadata: { reportCount: recentReportCount },
        });
        break;

      case 'temp_shadowban':
      case 'extended_shadowban':
      case 'severe_shadowban':
        if (shadowbanDuration) {
          shadowbanUser(reportedUserId, `Auto-shadowban: ${recentReportCount} reports`, shadowbanDuration);
          shadowbanned = true;

          // Apply karma penalty
          await addKarmaJob({
            userId: reportedUserId,
            amount: KARMA_PENALTIES.report_verified,
            reason: 'report_verified',
            metadata: { reportId, reportReason: reason },
          });

          // Significantly decrease moderation score
          const score = getUserModerationScore(reportedUserId);
          updateUserModerationScore(reportedUserId, score - 25);

          await addNotificationJob({
            userId: reportedUserId,
            type: 'penalty',
            title: 'Account Restricted',
            message: `Due to repeated reports, your matchmaking has been restricted for ${shadowbanDuration} hours.`,
            metadata: {
              reportCount: recentReportCount,
              duration: shadowbanDuration,
            },
          });
        }
        break;
    }

    // Trigger a full moderation check
    await addModerationJob({
      userId: reportedUserId,
      checkType: 'full_check',
      metadata: { triggeredBy: 'report', reportId },
    });

    markJobProcessed(idempotencyKey);

    console.log(
      `[ReportWorker] Processed report ${reportId}: action=${action}, ` +
      `shadowbanned=${shadowbanned}`
    );

    return {
      success: true,
      reportId,
      action,
      reportCount: recentReportCount,
      shadowbanned,
      shadowbanDuration,
    };
  } catch (error) {
    console.error(`[ReportWorker] Error processing report job ${job.id}:`, error);
    throw error;
  }
}

/**
 * Create and start the report worker
 */
export function createReportWorker(): Worker<ReportJobData> {
  const worker = new Worker<ReportJobData>(
    'report',
    processReport,
    {
      connection: createRedisConnection(),
      concurrency: 5, // Lower concurrency for reports
      limiter: {
        max: 50,
        duration: 1000,
      },
    }
  );

  worker.on('completed', (job) => {
    console.log(`[ReportWorker] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[ReportWorker] Job ${job?.id} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[ReportWorker] Worker error:', err);
  });

  worker.on('stalled', (jobId) => {
    console.warn(`[ReportWorker] Job ${jobId} stalled`);
  });

  console.log('[ReportWorker] Worker started');

  return worker;
}

export { processReport, REPORT_THRESHOLDS, SHADOWBAN_DURATIONS };
