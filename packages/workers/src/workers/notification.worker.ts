import { Worker, type Job } from 'bullmq';
import { createRedisConnection } from '../utils/redis.js';
import { getDatabase } from '../utils/db.js';
import type { NotificationJobData } from '../queues/index.js';
import { randomUUID } from 'crypto';

/**
 * Notification Worker - Handles user notifications
 *
 * Responsibilities:
 * - Store notifications in database
 * - Handle tier change notifications
 * - Handle achievement notifications
 * - Handle penalty notifications
 * - Handle system notifications
 *
 * Future expansion:
 * - Push notifications
 * - Email notifications
 * - WebSocket real-time delivery
 */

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
 * Store notification in database
 */
function storeNotification(
  userId: string,
  type: string,
  title: string,
  message: string,
  metadata?: Record<string, unknown>
): string {
  const db = getDatabase();
  const id = randomUUID();

  // Ensure notifications table exists
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      metadata TEXT,
      read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id)
  `);

  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, message, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(id, userId, type, title, message, metadata ? JSON.stringify(metadata) : null);

  return id;
}

/**
 * Get notification priority based on type
 */
function getNotificationPriority(type: NotificationJobData['type']): 'high' | 'normal' | 'low' {
  switch (type) {
    case 'penalty':
      return 'high';
    case 'tier_change':
    case 'achievement':
      return 'normal';
    case 'system':
    default:
      return 'low';
  }
}

/**
 * Process notification
 */
async function processNotification(job: Job<NotificationJobData>): Promise<{
  success: boolean;
  notificationId: string;
  userId: string;
  type: string;
  priority: string;
  delivered: boolean;
}> {
  const { userId, type, title, message, metadata, idempotencyKey } = job.data;

  console.log(`[NotificationWorker] Processing ${type} notification for user ${userId}`);

  // Idempotency check
  if (isJobProcessed(idempotencyKey)) {
    console.log(`[NotificationWorker] Job ${idempotencyKey} already processed, skipping`);
    return {
      success: true,
      notificationId: '',
      userId,
      type,
      priority: 'skipped',
      delivered: false,
    };
  }

  try {
    const priority = getNotificationPriority(type);

    // Store notification in database
    const notificationId = storeNotification(userId, type, title, message, metadata);

    // Future: Send push notification
    // await sendPushNotification(userId, { title, message, priority });

    // Future: Send WebSocket notification
    // await sendWebSocketNotification(userId, { id: notificationId, type, title, message });

    // Future: Send email for high-priority notifications
    // if (priority === 'high') {
    //   await sendEmailNotification(userId, { title, message });
    // }

    markJobProcessed(idempotencyKey);

    console.log(
      `[NotificationWorker] Notification ${notificationId} created for user ${userId}: ${title}`
    );

    return {
      success: true,
      notificationId,
      userId,
      type,
      priority,
      delivered: true,
    };
  } catch (error) {
    console.error(`[NotificationWorker] Error processing notification job ${job.id}:`, error);
    throw error;
  }
}

/**
 * Create and start the notification worker
 */
export function createNotificationWorker(): Worker<NotificationJobData> {
  const worker = new Worker<NotificationJobData>(
    'notification',
    processNotification,
    {
      connection: createRedisConnection(),
      concurrency: 15,
      limiter: {
        max: 100,
        duration: 1000,
      },
    }
  );

  worker.on('completed', (job) => {
    console.log(`[NotificationWorker] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[NotificationWorker] Job ${job?.id} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[NotificationWorker] Worker error:', err);
  });

  worker.on('stalled', (jobId) => {
    console.warn(`[NotificationWorker] Job ${jobId} stalled`);
  });

  console.log('[NotificationWorker] Worker started');

  return worker;
}

export { processNotification, storeNotification };
