import { Worker, type Job } from 'bullmq';
import { createRedisConnection } from '../utils/redis.js';
import {
  getUserSkipRate,
  getRecentReportCount,
  getUserModerationScore,
  updateUserModerationScore,
  shadowbanUser,
  isUserShadowbanned,
} from '../utils/db.js';
import type { ModerationJobData } from '../queues/index.js';
import { addNotificationJob, addKarmaJob } from '../queues/index.js';
import { KARMA_PENALTIES } from '@dirmegle/shared';

/**
 * Moderation Worker - Checks for toxic behavior patterns
 *
 * Responsibilities:
 * - Check skip rate
 * - Check report rate
 * - Adjust moderation score
 * - Apply matchmaking penalties
 */

// Moderation thresholds
const MODERATION_THRESHOLDS = {
  // Skip rate thresholds
  SKIP_RATE_WARNING: 0.4, // 40% skip rate
  SKIP_RATE_PENALTY: 0.6, // 60% skip rate
  SKIP_RATE_SEVERE: 0.8, // 80% skip rate

  // Report rate thresholds (reports per 24 hours)
  REPORT_RATE_WARNING: 2,
  REPORT_RATE_PENALTY: 4,
  REPORT_RATE_SEVERE: 6,

  // Moderation score thresholds
  SCORE_GOOD: 80,
  SCORE_WARNING: 60,
  SCORE_PENALTY: 40,
  SCORE_SHADOWBAN: 20,
};

// Score adjustments
const SCORE_ADJUSTMENTS = {
  SKIP_RATE_GOOD: 2, // Bonus for good skip rate
  SKIP_RATE_WARNING: -5,
  SKIP_RATE_PENALTY: -10,
  SKIP_RATE_SEVERE: -20,

  REPORT_RATE_GOOD: 2, // Bonus for no reports
  REPORT_RATE_WARNING: -8,
  REPORT_RATE_PENALTY: -15,
  REPORT_RATE_SEVERE: -25,

  POSITIVE_BEHAVIOR: 3, // Bonus for positive votes
  NEGATIVE_BEHAVIOR: -5, // Penalty for negative votes
};

const PROCESSED_JOBS_TTL = 60 * 60 * 1000; // 1 hour for moderation checks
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
 * Check skip rate and calculate score adjustment
 */
function checkSkipRate(userId: string): {
  skipRate: number;
  adjustment: number;
  severity: 'good' | 'warning' | 'penalty' | 'severe';
} {
  const skipRate = getUserSkipRate(userId, 20);

  if (skipRate >= MODERATION_THRESHOLDS.SKIP_RATE_SEVERE) {
    return { skipRate, adjustment: SCORE_ADJUSTMENTS.SKIP_RATE_SEVERE, severity: 'severe' };
  }
  if (skipRate >= MODERATION_THRESHOLDS.SKIP_RATE_PENALTY) {
    return { skipRate, adjustment: SCORE_ADJUSTMENTS.SKIP_RATE_PENALTY, severity: 'penalty' };
  }
  if (skipRate >= MODERATION_THRESHOLDS.SKIP_RATE_WARNING) {
    return { skipRate, adjustment: SCORE_ADJUSTMENTS.SKIP_RATE_WARNING, severity: 'warning' };
  }
  return { skipRate, adjustment: SCORE_ADJUSTMENTS.SKIP_RATE_GOOD, severity: 'good' };
}

/**
 * Check report rate and calculate score adjustment
 */
function checkReportRate(userId: string): {
  reportCount: number;
  adjustment: number;
  severity: 'good' | 'warning' | 'penalty' | 'severe';
} {
  const reportCount = getRecentReportCount(userId, 24);

  if (reportCount >= MODERATION_THRESHOLDS.REPORT_RATE_SEVERE) {
    return { reportCount, adjustment: SCORE_ADJUSTMENTS.REPORT_RATE_SEVERE, severity: 'severe' };
  }
  if (reportCount >= MODERATION_THRESHOLDS.REPORT_RATE_PENALTY) {
    return { reportCount, adjustment: SCORE_ADJUSTMENTS.REPORT_RATE_PENALTY, severity: 'penalty' };
  }
  if (reportCount >= MODERATION_THRESHOLDS.REPORT_RATE_WARNING) {
    return { reportCount, adjustment: SCORE_ADJUSTMENTS.REPORT_RATE_WARNING, severity: 'warning' };
  }
  return { reportCount, adjustment: SCORE_ADJUSTMENTS.REPORT_RATE_GOOD, severity: 'good' };
}

/**
 * Calculate behavior score adjustment from vote data
 */
function checkBehaviorScore(metadata?: Record<string, unknown>): number {
  if (!metadata?.votesReceived) return 0;

  const votes = metadata.votesReceived as {
    positive: number;
    negative: number;
  };

  let adjustment = 0;
  adjustment += votes.positive * SCORE_ADJUSTMENTS.POSITIVE_BEHAVIOR;
  adjustment += votes.negative * SCORE_ADJUSTMENTS.NEGATIVE_BEHAVIOR;

  // Cap the adjustment
  return Math.max(-20, Math.min(10, adjustment));
}

/**
 * Apply penalties based on moderation score
 */
async function applyPenalties(
  userId: string,
  newScore: number,
  previousScore: number
): Promise<string[]> {
  const appliedPenalties: string[] = [];

  // Check if score dropped below thresholds
  if (newScore <= MODERATION_THRESHOLDS.SCORE_SHADOWBAN && previousScore > MODERATION_THRESHOLDS.SCORE_SHADOWBAN) {
    // Auto-shadowban for very low scores
    if (!isUserShadowbanned(userId)) {
      shadowbanUser(userId, 'Low moderation score', 6); // 6 hours
      appliedPenalties.push('shadowban_6h');

      await addNotificationJob({
        userId,
        type: 'penalty',
        title: 'Matchmaking Restricted',
        message: 'Due to your behavior pattern, matchmaking has been temporarily restricted.',
        metadata: { score: newScore, duration: 6 },
      });
    }
  } else if (newScore <= MODERATION_THRESHOLDS.SCORE_PENALTY && previousScore > MODERATION_THRESHOLDS.SCORE_PENALTY) {
    // Apply karma penalty
    await addKarmaJob({
      userId,
      amount: KARMA_PENALTIES.toxic_behavior,
      reason: 'toxic_behavior',
      metadata: { moderationScore: newScore },
    });
    appliedPenalties.push('karma_penalty');

    await addNotificationJob({
      userId,
      type: 'penalty',
      title: 'Behavior Warning',
      message: 'Your behavior score has dropped. Please be more considerate to other users.',
      metadata: { score: newScore },
    });
  } else if (newScore <= MODERATION_THRESHOLDS.SCORE_WARNING && previousScore > MODERATION_THRESHOLDS.SCORE_WARNING) {
    // Send warning
    await addNotificationJob({
      userId,
      type: 'penalty',
      title: 'Behavior Notice',
      message: 'Your behavior score is declining. Try to be more positive in your interactions.',
      metadata: { score: newScore },
    });
    appliedPenalties.push('warning');
  }

  return appliedPenalties;
}

/**
 * Process moderation check
 */
async function processModeration(job: Job<ModerationJobData>): Promise<{
  success: boolean;
  userId: string;
  checkType: string;
  previousScore: number;
  newScore: number;
  adjustments: Record<string, number>;
  penalties: string[];
}> {
  const { userId, checkType, metadata, idempotencyKey } = job.data;

  console.log(`[ModerationWorker] Processing ${checkType} check for user ${userId}`);

  // Idempotency check (shorter TTL for moderation)
  if (isJobProcessed(idempotencyKey)) {
    console.log(`[ModerationWorker] Job ${idempotencyKey} already processed, skipping`);
    return {
      success: true,
      userId,
      checkType,
      previousScore: 0,
      newScore: 0,
      adjustments: {},
      penalties: [],
    };
  }

  try {
    const previousScore = getUserModerationScore(userId);
    const adjustments: Record<string, number> = {};
    let totalAdjustment = 0;

    // Perform checks based on checkType
    switch (checkType) {
      case 'skip_rate': {
        const result = checkSkipRate(userId);
        adjustments.skip_rate = result.adjustment;
        totalAdjustment += result.adjustment;
        console.log(`[ModerationWorker] Skip rate: ${(result.skipRate * 100).toFixed(1)}%, severity: ${result.severity}`);
        break;
      }

      case 'report_rate': {
        const result = checkReportRate(userId);
        adjustments.report_rate = result.adjustment;
        totalAdjustment += result.adjustment;
        console.log(`[ModerationWorker] Report count: ${result.reportCount}, severity: ${result.severity}`);
        break;
      }

      case 'behavior_score': {
        const adjustment = checkBehaviorScore(metadata);
        adjustments.behavior = adjustment;
        totalAdjustment += adjustment;
        console.log(`[ModerationWorker] Behavior adjustment: ${adjustment}`);
        break;
      }

      case 'full_check': {
        // Run all checks
        const skipResult = checkSkipRate(userId);
        adjustments.skip_rate = skipResult.adjustment;
        totalAdjustment += skipResult.adjustment;

        const reportResult = checkReportRate(userId);
        adjustments.report_rate = reportResult.adjustment;
        totalAdjustment += reportResult.adjustment;

        const behaviorAdjustment = checkBehaviorScore(metadata);
        adjustments.behavior = behaviorAdjustment;
        totalAdjustment += behaviorAdjustment;

        console.log(
          `[ModerationWorker] Full check - Skip: ${skipResult.severity}, ` +
          `Reports: ${reportResult.severity}, Behavior: ${behaviorAdjustment}`
        );
        break;
      }
    }

    // Calculate new score (clamped between 0 and 100)
    const newScore = Math.max(0, Math.min(100, previousScore + totalAdjustment));

    // Update the moderation score
    updateUserModerationScore(userId, newScore);

    // Apply penalties if needed
    const penalties = await applyPenalties(userId, newScore, previousScore);

    markJobProcessed(idempotencyKey);

    console.log(
      `[ModerationWorker] User ${userId} score: ${previousScore} -> ${newScore} ` +
      `(adjustment: ${totalAdjustment >= 0 ? '+' : ''}${totalAdjustment})`
    );

    return {
      success: true,
      userId,
      checkType,
      previousScore,
      newScore,
      adjustments,
      penalties,
    };
  } catch (error) {
    console.error(`[ModerationWorker] Error processing moderation job ${job.id}:`, error);
    throw error;
  }
}

/**
 * Create and start the moderation worker
 */
export function createModerationWorker(): Worker<ModerationJobData> {
  const worker = new Worker<ModerationJobData>(
    'moderation',
    processModeration,
    {
      connection: createRedisConnection(),
      concurrency: 10,
      limiter: {
        max: 100,
        duration: 1000,
      },
    }
  );

  worker.on('completed', (job) => {
    console.log(`[ModerationWorker] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[ModerationWorker] Job ${job?.id} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[ModerationWorker] Worker error:', err);
  });

  worker.on('stalled', (jobId) => {
    console.warn(`[ModerationWorker] Job ${jobId} stalled`);
  });

  console.log('[ModerationWorker] Worker started');

  return worker;
}

export { processModeration, MODERATION_THRESHOLDS, SCORE_ADJUSTMENTS };
