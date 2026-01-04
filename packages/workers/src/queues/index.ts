import { Queue, type QueueOptions } from 'bullmq';
import { createRedisConnection } from '../utils/redis.js';
import type { KarmaReason } from '@dirmegle/shared';

/**
 * Queue definitions for Dirmegle background job processing
 * All queues share the same Redis connection options
 */

const defaultQueueOptions: QueueOptions = {
  connection: createRedisConnection(),
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: {
      count: 1000, // Keep last 1000 completed jobs
      age: 24 * 60 * 60, // Remove after 24 hours
    },
    removeOnFail: {
      count: 5000, // Keep last 5000 failed jobs for debugging
      age: 7 * 24 * 60 * 60, // Remove after 7 days
    },
  },
};

// ============================================================================
// Queue Type Definitions
// ============================================================================

export interface KarmaJobData {
  userId: string;
  amount: number;
  reason: KarmaReason;
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
}

export interface MatchEndJobData {
  matchId: string;
  userId: string;
  duration: number; // in seconds
  mode: string;
  votesReceived: {
    positive: number;
    negative: number;
    funny: number;
    interesting: number;
  };
  gamesPlayed: number;
  gamesWon: number;
  wasHost: boolean;
  streakCount: number;
  isFirstMatch: boolean;
  idempotencyKey: string;
}

export interface ReportJobData {
  reportId: string;
  reporterId: string;
  reportedUserId: string;
  matchId: string;
  reason: 'harassment' | 'inappropriate_content' | 'spam' | 'cheating' | 'other';
  description?: string;
  idempotencyKey: string;
}

export interface ModerationJobData {
  userId: string;
  checkType: 'skip_rate' | 'report_rate' | 'behavior_score' | 'full_check';
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
}

export interface CleanupJobData {
  taskType: 'expired_sessions' | 'old_matches' | 'old_karma' | 'full_cleanup';
  daysToKeep?: number;
  idempotencyKey: string;
}

export interface NotificationJobData {
  userId: string;
  type: 'tier_change' | 'achievement' | 'penalty' | 'system';
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
}

// ============================================================================
// Queue Instances
// ============================================================================

/**
 * Karma Queue - Process karma transactions
 * Handles XP additions/removals, tier changes, stat updates
 */
export const karmaQueue = new Queue<KarmaJobData>('karma', {
  ...defaultQueueOptions,
  defaultJobOptions: {
    ...defaultQueueOptions.defaultJobOptions,
    priority: 2, // High priority
  },
});

/**
 * Match End Queue - Process match endings
 * Calculates XP breakdown, updates stats, records history
 */
export const matchEndQueue = new Queue<MatchEndJobData>('match-end', {
  ...defaultQueueOptions,
  defaultJobOptions: {
    ...defaultQueueOptions.defaultJobOptions,
    priority: 1, // Highest priority - user experience
  },
});

/**
 * Report Queue - Process user reports
 * Stores reports, checks thresholds, applies penalties
 */
export const reportQueue = new Queue<ReportJobData>('report', {
  ...defaultQueueOptions,
  defaultJobOptions: {
    ...defaultQueueOptions.defaultJobOptions,
    priority: 3, // Medium-high priority
  },
});

/**
 * Moderation Queue - Check for toxic behavior
 * Analyzes skip rates, report rates, adjusts moderation scores
 */
export const moderationQueue = new Queue<ModerationJobData>('moderation', {
  ...defaultQueueOptions,
  defaultJobOptions: {
    ...defaultQueueOptions.defaultJobOptions,
    priority: 4, // Medium priority
  },
});

/**
 * Cleanup Queue - Scheduled cleanup tasks
 * Removes expired sessions, old match data, archives karma transactions
 */
export const cleanupQueue = new Queue<CleanupJobData>('cleanup', {
  ...defaultQueueOptions,
  defaultJobOptions: {
    ...defaultQueueOptions.defaultJobOptions,
    priority: 10, // Low priority - background task
    attempts: 5, // More retries for cleanup tasks
  },
});

/**
 * Notification Queue - Future notifications (prepared for expansion)
 * Handles tier changes, achievements, penalties, system notifications
 */
export const notificationQueue = new Queue<NotificationJobData>('notification', {
  ...defaultQueueOptions,
  defaultJobOptions: {
    ...defaultQueueOptions.defaultJobOptions,
    priority: 5, // Medium priority
  },
});

// ============================================================================
// Queue Helpers
// ============================================================================

/**
 * Add a karma job to the queue
 */
export async function addKarmaJob(data: Omit<KarmaJobData, 'idempotencyKey'>) {
  const idempotencyKey = `karma:${data.userId}:${data.reason}:${Date.now()}`;
  return karmaQueue.add('process-karma', { ...data, idempotencyKey }, {
    jobId: idempotencyKey,
  });
}

/**
 * Add a match end job to the queue
 */
export async function addMatchEndJob(data: Omit<MatchEndJobData, 'idempotencyKey'>) {
  const idempotencyKey = `match-end:${data.matchId}:${data.userId}`;
  return matchEndQueue.add('process-match-end', { ...data, idempotencyKey }, {
    jobId: idempotencyKey,
  });
}

/**
 * Add a report job to the queue
 */
export async function addReportJob(data: Omit<ReportJobData, 'idempotencyKey'>) {
  const idempotencyKey = `report:${data.reportId}`;
  return reportQueue.add('process-report', { ...data, idempotencyKey }, {
    jobId: idempotencyKey,
  });
}

/**
 * Add a moderation check job to the queue
 */
export async function addModerationJob(data: Omit<ModerationJobData, 'idempotencyKey'>) {
  const idempotencyKey = `moderation:${data.userId}:${data.checkType}:${Date.now()}`;
  return moderationQueue.add('check-moderation', { ...data, idempotencyKey }, {
    jobId: idempotencyKey,
  });
}

/**
 * Add a cleanup job to the queue
 */
export async function addCleanupJob(data: Omit<CleanupJobData, 'idempotencyKey'>) {
  const idempotencyKey = `cleanup:${data.taskType}:${Date.now()}`;
  return cleanupQueue.add('run-cleanup', { ...data, idempotencyKey }, {
    jobId: idempotencyKey,
  });
}

/**
 * Add a notification job to the queue
 */
export async function addNotificationJob(data: Omit<NotificationJobData, 'idempotencyKey'>) {
  const idempotencyKey = `notification:${data.userId}:${data.type}:${Date.now()}`;
  return notificationQueue.add('send-notification', { ...data, idempotencyKey }, {
    jobId: idempotencyKey,
  });
}

/**
 * Schedule recurring cleanup jobs
 */
export async function scheduleCleanupJobs() {
  // Clean expired sessions every hour
  await cleanupQueue.add(
    'scheduled-cleanup-sessions',
    {
      taskType: 'expired_sessions',
      idempotencyKey: `cleanup:expired_sessions:scheduled`,
    },
    {
      repeat: {
        every: 60 * 60 * 1000, // 1 hour
      },
      jobId: 'scheduled-cleanup-sessions',
    }
  );

  // Clean old match data daily at 3 AM
  await cleanupQueue.add(
    'scheduled-cleanup-matches',
    {
      taskType: 'old_matches',
      daysToKeep: 30,
      idempotencyKey: `cleanup:old_matches:scheduled`,
    },
    {
      repeat: {
        pattern: '0 3 * * *', // 3 AM daily
      },
      jobId: 'scheduled-cleanup-matches',
    }
  );

  // Archive old karma transactions weekly on Sunday at 4 AM
  await cleanupQueue.add(
    'scheduled-cleanup-karma',
    {
      taskType: 'old_karma',
      daysToKeep: 90,
      idempotencyKey: `cleanup:old_karma:scheduled`,
    },
    {
      repeat: {
        pattern: '0 4 * * 0', // 4 AM every Sunday
      },
      jobId: 'scheduled-cleanup-karma',
    }
  );

  console.log('[Queues] Scheduled cleanup jobs registered');
}

/**
 * Get all queues for management
 */
export function getAllQueues() {
  return {
    karma: karmaQueue,
    matchEnd: matchEndQueue,
    report: reportQueue,
    moderation: moderationQueue,
    cleanup: cleanupQueue,
    notification: notificationQueue,
  };
}

/**
 * Close all queue connections
 */
export async function closeAllQueues() {
  await Promise.all([
    karmaQueue.close(),
    matchEndQueue.close(),
    reportQueue.close(),
    moderationQueue.close(),
    cleanupQueue.close(),
    notificationQueue.close(),
  ]);
  console.log('[Queues] All queues closed');
}
