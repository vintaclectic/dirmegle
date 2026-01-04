import Redis from 'ioredis';
import { CONFIG } from '@dirmegle/shared';

/**
 * Redis connection singleton for BullMQ workers
 * Uses ioredis for robust connection handling
 */

let redisConnection: Redis | null = null;

export function getRedisConnection(): Redis {
  if (!redisConnection) {
    redisConnection = new Redis({
      host: CONFIG.REDIS_HOST,
      port: CONFIG.REDIS_PORT,
      maxRetriesPerRequest: null, // Required for BullMQ
      enableReadyCheck: false,
      retryStrategy(times: number) {
        const delay = Math.min(times * 50, 2000);
        console.log(`[Redis] Reconnecting... attempt ${times}, delay ${delay}ms`);
        return delay;
      },
      reconnectOnError(err: Error) {
        const targetErrors = ['READONLY', 'ECONNRESET', 'ETIMEDOUT'];
        return targetErrors.some(e => err.message.includes(e));
      },
    });

    redisConnection.on('connect', () => {
      console.log('[Redis] Connected to Redis server');
    });

    redisConnection.on('ready', () => {
      console.log('[Redis] Redis connection ready');
    });

    redisConnection.on('error', (err: Error) => {
      console.error('[Redis] Connection error:', err.message);
    });

    redisConnection.on('close', () => {
      console.log('[Redis] Connection closed');
    });
  }

  return redisConnection;
}

export async function closeRedisConnection(): Promise<void> {
  if (redisConnection) {
    await redisConnection.quit();
    redisConnection = null;
    console.log('[Redis] Connection closed gracefully');
  }
}

/**
 * Create a new Redis connection for BullMQ workers
 * Each worker should have its own connection
 */
export function createRedisConnection(): Redis {
  return new Redis({
    host: CONFIG.REDIS_HOST,
    port: CONFIG.REDIS_PORT,
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy(times: number) {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
  });
}

export { Redis };
