import { Worker, type Job } from 'bullmq';
import { createRedisConnection } from '../utils/redis.js';
import {
  getDatabase,
  getUserKarmaXP,
  updateUserKarmaXP,
  updateUserTier,
  recordKarmaTransaction,
  runTransaction,
} from '../utils/db.js';
import { getTierFromXP, KARMA_REWARDS, KARMA_PENALTIES } from '@dirmegle/shared';
import type { KarmaJobData } from '../queues/index.js';
import { addNotificationJob } from '../queues/index.js';
import { randomUUID } from 'crypto';

/**
 * Karma Worker - Processes karma transactions
 *
 * Responsibilities:
 * - Process karma additions/removals
 * - Check for tier changes
 * - Update user stats
 * - Handle idempotency to prevent duplicate processing
 */

const PROCESSED_JOBS_TTL = 24 * 60 * 60 * 1000; // 24 hours
const processedJobs = new Map<string, number>();

/**
 * Check if a job has already been processed (idempotency)
 */
function isJobProcessed(idempotencyKey: string): boolean {
  const processedAt = processedJobs.get(idempotencyKey);
  if (!processedAt) return false;

  // Clean up old entries
  if (Date.now() - processedAt > PROCESSED_JOBS_TTL) {
    processedJobs.delete(idempotencyKey);
    return false;
  }

  return true;
}

/**
 * Mark a job as processed
 */
function markJobProcessed(idempotencyKey: string): void {
  processedJobs.set(idempotencyKey, Date.now());

  // Periodic cleanup of old entries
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
 * Process a karma transaction
 */
async function processKarma(job: Job<KarmaJobData>): Promise<{
  success: boolean;
  previousXP: number;
  newXP: number;
  previousTier: string;
  newTier: string;
  tierChanged: boolean;
}> {
  const { userId, amount, reason, metadata, idempotencyKey } = job.data;

  console.log(`[KarmaWorker] Processing karma job ${job.id} for user ${userId}`);

  // Idempotency check
  if (isJobProcessed(idempotencyKey)) {
    console.log(`[KarmaWorker] Job ${idempotencyKey} already processed, skipping`);
    return {
      success: true,
      previousXP: 0,
      newXP: 0,
      previousTier: 'unknown',
      newTier: 'unknown',
      tierChanged: false,
    };
  }

  try {
    // Validate karma amount based on reason
    let validatedAmount = amount;
    if (reason in KARMA_REWARDS) {
      validatedAmount = Math.abs(amount); // Rewards should be positive
    } else if (reason in KARMA_PENALTIES) {
      validatedAmount = -Math.abs(amount); // Penalties should be negative
    }

    // Process in a transaction for consistency
    const result = runTransaction((db) => {
      // Get current XP
      const previousXP = getUserKarmaXP(userId);
      const previousTier = getTierFromXP(previousXP);

      // Calculate new XP (minimum 0)
      const newXP = Math.max(0, previousXP + validatedAmount);
      const newTier = getTierFromXP(newXP);

      // Update user's karma XP
      updateUserKarmaXP(userId, newXP);

      // Record the transaction
      const transactionId = randomUUID();
      recordKarmaTransaction(
        transactionId,
        userId,
        validatedAmount,
        reason,
        metadata ? JSON.stringify(metadata) : undefined
      );

      // Update tier if changed
      const tierChanged = previousTier !== newTier;
      if (tierChanged) {
        updateUserTier(userId, newTier);
        console.log(`[KarmaWorker] User ${userId} tier changed: ${previousTier} -> ${newTier}`);
      }

      return {
        success: true,
        previousXP,
        newXP,
        previousTier,
        newTier,
        tierChanged,
      };
    });

    // Mark job as processed
    markJobProcessed(idempotencyKey);

    // If tier changed, queue a notification
    if (result.tierChanged) {
      await addNotificationJob({
        userId,
        type: 'tier_change',
        title: 'Tier Up!',
        message: `Congratulations! You've reached the ${result.newTier} tier!`,
        metadata: {
          previousTier: result.previousTier,
          newTier: result.newTier,
          xp: result.newXP,
        },
      });
    }

    console.log(
      `[KarmaWorker] Processed karma for user ${userId}: ` +
      `${result.previousXP} -> ${result.newXP} (${validatedAmount >= 0 ? '+' : ''}${validatedAmount})`
    );

    return result;
  } catch (error) {
    console.error(`[KarmaWorker] Error processing karma job ${job.id}:`, error);
    throw error; // Re-throw to trigger retry
  }
}

/**
 * Create and start the karma worker
 */
export function createKarmaWorker(): Worker<KarmaJobData> {
  const worker = new Worker<KarmaJobData>(
    'karma',
    processKarma,
    {
      connection: createRedisConnection(),
      concurrency: 10, // Process up to 10 jobs concurrently
      limiter: {
        max: 100,
        duration: 1000, // Max 100 jobs per second
      },
    }
  );

  worker.on('completed', (job) => {
    console.log(`[KarmaWorker] Job ${job.id} completed successfully`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[KarmaWorker] Job ${job?.id} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[KarmaWorker] Worker error:', err);
  });

  worker.on('stalled', (jobId) => {
    console.warn(`[KarmaWorker] Job ${jobId} stalled`);
  });

  console.log('[KarmaWorker] Worker started');

  return worker;
}

export { processKarma };
