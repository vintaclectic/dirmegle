import { Redis } from 'ioredis';

const REDIS_HOST = process.env['REDIS_HOST'] || 'localhost';
const REDIS_PORT = parseInt(process.env['REDIS_PORT'] || '6379', 10);
const REDIS_PASSWORD = process.env['REDIS_PASSWORD'] || undefined;

/**
 * Reconnect forever, with bounded backoff.
 *
 * An earlier version returned `null` after 10 attempts, which tells ioredis to
 * STOP RECONNECTING PERMANENTLY — the client is dead for the life of the
 * process. With 100ms..3s backoff those 10 attempts elapse in ~20 seconds, so
 * any boot where signaling came up before redis (systemd/pm2 ordering, a redis
 * restart, a WSL cold start) killed matchmaking until someone noticed. That is
 * exactly what happened: signaling started 1m49s ahead of redis and served
 * `500 Connection is closed` for ~15 hours — no pairing, and no host bots,
 * because the supervisor could never read the queue to see a lonely user.
 *
 * Redis being briefly unreachable is a transient condition, never a reason to
 * give up for good. We retry indefinitely and cap the delay so a long outage
 * costs one reconnect every 3s instead of a dead process.
 */
function retryStrategy(times: number): number {
  const delay = Math.min(times * 100, 3000);
  if (times === 1 || times % 20 === 0) {
    console.warn(`[Redis] disconnected — reconnect attempt ${times}, retrying every ${delay}ms`);
  }
  return delay;
}

/**
 * `maxRetriesPerRequest: null` keeps commands queued across a reconnect rather
 * than failing them after 3 tries. Paired with `enableOfflineQueue`, a command
 * issued mid-outage resolves once the link is back instead of throwing.
 */
const baseOptions = {
  host: REDIS_HOST,
  port: REDIS_PORT,
  password: REDIS_PASSWORD,
  // Our keys are unprefixed (user:state:*), so a shared redis needs its own db.
  db: parseInt(process.env['REDIS_DB'] || '0', 10),
  maxRetriesPerRequest: null,
  retryStrategy,
  reconnectOnError(err: Error) {
    const targetErrors = ['READONLY', 'ECONNRESET', 'EPIPE'];
    if (targetErrors.some(e => err.message.includes(e))) {
      console.log('[Redis] Reconnecting due to error:', err.message);
      return true;
    }
    return false;
  },
  enableOfflineQueue: true,
  connectTimeout: 10000,
  keepAlive: 30000,
} as const;

// Main Redis client for general operations
export const redis = new Redis({ ...baseOptions, enableReadyCheck: true, lazyConnect: false });

// Pub client for publishing messages
export const redisPub = new Redis({ ...baseOptions });

// Sub client for subscribing to messages
export const redisSub = new Redis({ ...baseOptions });

// A dead client must never be silent again — surface every link error.
for (const [name, client] of [['main', redis], ['pub', redisPub], ['sub', redisSub]] as const) {
  client.on('error', (err: Error) => console.error(`[Redis:${name}]`, err.message));
  client.on('ready', () => console.log(`[Redis:${name}] ready`));
}

// Redis key prefixes
export const REDIS_KEYS = {
  // Matchmaking queues
  QUEUE_PREFIX: 'matchmaking:queue:',
  QUEUE_SOLO: 'matchmaking:queue:solo',
  QUEUE_DUO: 'matchmaking:queue:duo',
  QUEUE_TRIO: 'matchmaking:queue:trio',
  QUEUE_PARTY: 'matchmaking:queue:party',
  QUEUE_ARENA: 'matchmaking:queue:arena',
  QUEUE_TOPIC: 'matchmaking:queue:topic',

  // User state
  USER_SOCKET: 'user:socket:',
  USER_STATE: 'user:state:',
  USER_MATCH: 'user:match:',

  // Room/Match state
  ROOM_PREFIX: 'room:',
  ROOM_PARTICIPANTS: 'room:participants:',
  ROOM_STATE: 'room:state:',

  // Pub/Sub channels
  CHANNEL_MATCH_FOUND: 'channel:match:found',
  CHANNEL_ROOM_UPDATE: 'channel:room:update',
  CHANNEL_USER_ACTION: 'channel:user:action',
} as const;

// Queue operations
export async function addToQueue(
  queueKey: string,
  userId: string,
  score: number,
  data: Record<string, unknown>
): Promise<void> {
  const multi = redis.multi();

  // Add to sorted set with score (timestamp for FIFO, or priority)
  multi.zadd(queueKey, score, userId);

  // Store user matchmaking data
  multi.hset(`${REDIS_KEYS.USER_STATE}${userId}`, {
    ...data,
    queuedAt: Date.now(),
    queueKey,
  });

  await multi.exec();
}

export async function removeFromQueue(queueKey: string, userId: string): Promise<void> {
  const multi = redis.multi();

  multi.zrem(queueKey, userId);
  multi.del(`${REDIS_KEYS.USER_STATE}${userId}`);

  await multi.exec();
}

export async function getQueueMembers(
  queueKey: string,
  count: number = 10
): Promise<string[]> {
  // Get oldest members first (lowest scores)
  return redis.zrange(queueKey, 0, count - 1);
}

export async function getQueueSize(queueKey: string): Promise<number> {
  return redis.zcard(queueKey);
}

export async function getUserState(userId: string): Promise<Record<string, string> | null> {
  const state = await redis.hgetall(`${REDIS_KEYS.USER_STATE}${userId}`);
  return Object.keys(state).length > 0 ? state : null;
}

// Pub/Sub operations
export async function publish(channel: string, message: Record<string, unknown>): Promise<void> {
  await redisPub.publish(channel, JSON.stringify(message));
}

export function subscribe(channel: string, callback: (message: Record<string, unknown>) => void): void {
  redisSub.subscribe(channel);
  redisSub.on('message', (ch, msg) => {
    if (ch === channel) {
      try {
        const parsed = JSON.parse(msg) as Record<string, unknown>;
        callback(parsed);
      } catch {
        console.error('Failed to parse pub/sub message:', msg);
      }
    }
  });
}

// User-socket mapping for multi-instance support
export async function setUserSocket(userId: string, socketId: string, instanceId: string): Promise<void> {
  await redis.hset(`${REDIS_KEYS.USER_SOCKET}${userId}`, {
    socketId,
    instanceId,
    connectedAt: Date.now(),
  });
}

export async function getUserSocket(userId: string): Promise<{ socketId: string; instanceId: string } | null> {
  const data = await redis.hgetall(`${REDIS_KEYS.USER_SOCKET}${userId}`);
  if (data['socketId'] && data['instanceId']) {
    return { socketId: data['socketId'], instanceId: data['instanceId'] };
  }
  return null;
}

export async function removeUserSocket(userId: string): Promise<void> {
  await redis.del(`${REDIS_KEYS.USER_SOCKET}${userId}`);
}

// User-match mapping
export async function setUserMatch(userId: string, matchId: string): Promise<void> {
  await redis.set(`${REDIS_KEYS.USER_MATCH}${userId}`, matchId);
}

export async function getUserMatch(userId: string): Promise<string | null> {
  return redis.get(`${REDIS_KEYS.USER_MATCH}${userId}`);
}

export async function removeUserMatch(userId: string): Promise<void> {
  await redis.del(`${REDIS_KEYS.USER_MATCH}${userId}`);
}

// Cleanup on shutdown
export async function closeRedisConnections(): Promise<void> {
  await Promise.all([
    redis.quit(),
    redisPub.quit(),
    redisSub.quit(),
  ]);
}

// Error handlers
redis.on('error', (err) => console.error('Redis error:', err));
redisPub.on('error', (err) => console.error('Redis pub error:', err));
redisSub.on('error', (err) => console.error('Redis sub error:', err));

redis.on('connect', () => console.log('Redis connected'));
redisPub.on('connect', () => console.log('Redis pub connected'));
redisSub.on('connect', () => console.log('Redis sub connected'));

redis.on('close', () => console.warn('[Redis] Connection closed'));
redisPub.on('close', () => console.warn('[Redis Pub] Connection closed'));
redisSub.on('close', () => console.warn('[Redis Sub] Connection closed'));

redis.on('reconnecting', (delay) => console.log(`[Redis] Reconnecting in ${delay}ms...`));
redisPub.on('reconnecting', (delay) => console.log(`[Redis Pub] Reconnecting in ${delay}ms...`));
redisSub.on('reconnecting', (delay) => console.log(`[Redis Sub] Reconnecting in ${delay}ms...`));
