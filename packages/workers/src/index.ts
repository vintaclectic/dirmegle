import type { Worker } from 'bullmq';
import { closeRedisConnection } from './utils/redis.js';
import { closeDatabase } from './utils/db.js';
import { closeAllQueues, scheduleCleanupJobs, getAllQueues } from './queues/index.js';
import { createKarmaWorker } from './workers/karma.worker.js';
import { createMatchEndWorker } from './workers/matchEnd.worker.js';
import { createReportWorker } from './workers/report.worker.js';
import { createModerationWorker } from './workers/moderation.worker.js';
import { createCleanupWorker } from './workers/cleanup.worker.js';
import { createNotificationWorker } from './workers/notification.worker.js';

/**
 * Dirmegle Workers - Background Job Processing
 *
 * This is the main orchestrator for all BullMQ workers.
 * It initializes workers, handles graceful shutdown, and provides health checks.
 */

interface WorkerRegistry {
  karma: Worker | null;
  matchEnd: Worker | null;
  report: Worker | null;
  moderation: Worker | null;
  cleanup: Worker | null;
  notification: Worker | null;
}

const workers: WorkerRegistry = {
  karma: null,
  matchEnd: null,
  report: null,
  moderation: null,
  cleanup: null,
  notification: null,
};

let isShuttingDown = false;
let healthCheckInterval: ReturnType<typeof setInterval> | null = null;

/**
 * Initialize all workers
 */
async function initializeWorkers(): Promise<void> {
  console.log('[Workers] Initializing all workers...');

  try {
    // Create all workers
    workers.karma = createKarmaWorker();
    workers.matchEnd = createMatchEndWorker();
    workers.report = createReportWorker();
    workers.moderation = createModerationWorker();
    workers.cleanup = createCleanupWorker();
    workers.notification = createNotificationWorker();

    // Schedule recurring cleanup jobs
    await scheduleCleanupJobs();

    console.log('[Workers] All workers initialized successfully');
  } catch (error) {
    console.error('[Workers] Failed to initialize workers:', error);
    throw error;
  }
}

/**
 * Get worker health status
 */
function getHealthStatus(): {
  healthy: boolean;
  workers: Record<string, { running: boolean; paused: boolean }>;
  queues: Record<string, { waiting: number; active: number; failed: number }>;
} {
  const workerStatus: Record<string, { running: boolean; paused: boolean }> = {};

  for (const [name, worker] of Object.entries(workers)) {
    workerStatus[name] = {
      running: worker !== null && !worker.isPaused(),
      paused: worker?.isPaused() ?? false,
    };
  }

  // Note: Queue stats would require async calls, simplified for health check
  const healthy = Object.values(workerStatus).every(s => s.running);

  return {
    healthy,
    workers: workerStatus,
    queues: {}, // Would need async to populate
  };
}

/**
 * Log health status periodically
 */
function startHealthCheck(intervalMs: number = 60000): void {
  healthCheckInterval = setInterval(async () => {
    if (isShuttingDown) return;

    const status = getHealthStatus();
    const queues = getAllQueues();

    // Get queue counts
    const queueStats: Record<string, { waiting: number; active: number; failed: number }> = {};

    for (const [name, queue] of Object.entries(queues)) {
      try {
        const [waiting, active, failed] = await Promise.all([
          queue.getWaitingCount(),
          queue.getActiveCount(),
          queue.getFailedCount(),
        ]);
        queueStats[name] = { waiting, active, failed };
      } catch (error) {
        queueStats[name] = { waiting: -1, active: -1, failed: -1 };
      }
    }

    console.log('[Health] Status:', JSON.stringify({
      healthy: status.healthy,
      workers: status.workers,
      queues: queueStats,
      timestamp: new Date().toISOString(),
    }));
  }, intervalMs);
}

/**
 * Stop health checks
 */
function stopHealthCheck(): void {
  if (healthCheckInterval) {
    clearInterval(healthCheckInterval);
    healthCheckInterval = null;
  }
}

/**
 * Gracefully shutdown all workers
 */
async function shutdown(signal?: string): Promise<void> {
  if (isShuttingDown) {
    console.log('[Workers] Shutdown already in progress...');
    return;
  }

  isShuttingDown = true;
  console.log(`[Workers] Graceful shutdown initiated${signal ? ` (${signal})` : ''}...`);

  // Stop health checks
  stopHealthCheck();

  // Close all workers gracefully
  const workerClosePromises: Promise<void>[] = [];

  for (const [name, worker] of Object.entries(workers)) {
    if (worker) {
      console.log(`[Workers] Closing ${name} worker...`);
      workerClosePromises.push(
        worker.close().then(() => {
          console.log(`[Workers] ${name} worker closed`);
        }).catch((error: unknown) => {
          console.error(`[Workers] Error closing ${name} worker:`, error);
        })
      );
    }
  }

  // Wait for all workers to close (with timeout)
  try {
    await Promise.race([
      Promise.all(workerClosePromises),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Worker shutdown timeout')), 30000)
      ),
    ]);
  } catch (error) {
    console.error('[Workers] Worker shutdown error:', error);
  }

  // Close queues
  try {
    await closeAllQueues();
  } catch (error) {
    console.error('[Workers] Error closing queues:', error);
  }

  // Close Redis connection
  try {
    await closeRedisConnection();
  } catch (error) {
    console.error('[Workers] Error closing Redis:', error);
  }

  // Close database connection
  try {
    closeDatabase();
  } catch (error) {
    console.error('[Workers] Error closing database:', error);
  }

  console.log('[Workers] Graceful shutdown complete');
}

/**
 * Setup signal handlers for graceful shutdown
 */
function setupSignalHandlers(): void {
  // Handle SIGTERM (Docker, Kubernetes)
  process.on('SIGTERM', async () => {
    await shutdown('SIGTERM');
    process.exit(0);
  });

  // Handle SIGINT (Ctrl+C)
  process.on('SIGINT', async () => {
    await shutdown('SIGINT');
    process.exit(0);
  });

  // Handle uncaught exceptions
  process.on('uncaughtException', async (error) => {
    console.error('[Workers] Uncaught exception:', error);
    await shutdown('uncaughtException');
    process.exit(1);
  });

  // Handle unhandled promise rejections
  process.on('unhandledRejection', async (reason, promise) => {
    console.error('[Workers] Unhandled rejection at:', promise, 'reason:', reason);
    await shutdown('unhandledRejection');
    process.exit(1);
  });
}

/**
 * Main entry point
 */
async function main(): Promise<void> {
  console.log('='.repeat(60));
  console.log('[Workers] Dirmegle Background Job Processor');
  console.log('[Workers] Starting...');
  console.log('='.repeat(60));

  // Setup signal handlers
  setupSignalHandlers();

  try {
    // Initialize all workers
    await initializeWorkers();

    // Start health check logging
    startHealthCheck(60000); // Every minute

    console.log('='.repeat(60));
    console.log('[Workers] All systems operational');
    console.log('[Workers] Press Ctrl+C to shutdown');
    console.log('='.repeat(60));
  } catch (error) {
    console.error('[Workers] Failed to start:', error);
    await shutdown('startup-error');
    process.exit(1);
  }
}

// Run the main function
main().catch((error) => {
  console.error('[Workers] Fatal error:', error);
  process.exit(1);
});

// Export for external use
export {
  workers,
  getHealthStatus,
  shutdown,
  initializeWorkers,
};

// Re-export queue utilities for API integration
export * from './queues/index.js';
