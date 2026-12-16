import './env.js'; // must stay first
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server } from 'socket.io';
import type { SignalingServer } from './types.js';
import { handleConnection, handleMatchFound, getConnectedUserCount } from './socket/handlers.js';
import { startMatchmaking, stopMatchmaking, getQueueStats } from './services/matchmaking.js';
import { closeRedisConnections } from './services/redis.js';
import { getActiveRoomsCount, cleanupStaleRooms } from './services/rooms.js';

// Configuration
const PORT = parseInt(process.env.PORT || '4501', 10);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:4502';
const NODE_ENV = process.env.NODE_ENV || 'development';
const isDev = NODE_ENV !== 'production';

// Create Fastify instance
const app = Fastify({
  logger: isDev
    ? {
        level: process.env.LOG_LEVEL || 'debug',
        transport: {
          target: 'pino-pretty',
          options: {
            translateTime: 'HH:MM:ss Z',
            ignore: 'pid,hostname',
          },
        },
      }
    : {
        level: process.env.LOG_LEVEL || 'info',
      },
});

/**
 * Allowed browser origins.
 *
 * Production hosts are hardcoded alongside FRONTEND_ORIGIN on purpose: this is
 * the signaling server, so if CORS refuses the real site NOBODY matches with
 * anybody — the queue just spins forever while /health reports "ok". Relying on
 * a single env var being set correctly is too fragile for that failure mode.
 */
const ALLOWED_ORIGINS = [
  FRONTEND_ORIGIN,
  'https://dirmegle.com',
  'https://www.dirmegle.com',
  // Live public home until the dirmegle.com zone is reachable from this machine.
  'https://dirmegle.vintaclectic.com',
  'http://localhost:4502',
  ...(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
];

// Register CORS
await app.register(cors, {
  origin: ALLOWED_ORIGINS,
  methods: ['GET', 'POST'],
  credentials: true,
});

// Create Socket.IO server
const io: SignalingServer = new Server(app.server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingTimeout: 30000,
  pingInterval: 10000,
  transports: ['websocket', 'polling'],
  allowUpgrades: true,
  perMessageDeflate: {
    threshold: 1024, // Only compress messages > 1KB
  },
  maxHttpBufferSize: 1e6, // 1MB max message size
});

// Health check endpoint
app.get('/health', async () => {
  const queueStats = await getQueueStats();
  const totalInQueue = Object.values(queueStats).reduce((a, b) => a + b, 0);

  return {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    connections: getConnectedUserCount(),
    activeRooms: getActiveRoomsCount(),
    queues: queueStats,
    totalInQueue,
  };
});

// Stats endpoint
app.get('/stats', async () => {
  const queueStats = await getQueueStats();

  return {
    connections: getConnectedUserCount(),
    activeRooms: getActiveRoomsCount(),
    queues: queueStats,
    memory: process.memoryUsage(),
    uptime: process.uptime(),
  };
});

// Ready endpoint for k8s readiness probe
app.get('/ready', async () => {
  return { ready: true };
});

// Socket.IO connection handler
io.on('connection', handleConnection(io));

// Start matchmaking service
startMatchmaking(io, (result) => {
  handleMatchFound(io, result);
});

// Periodic cleanup of stale rooms
const cleanupInterval = setInterval(async () => {
  const cleaned = await cleanupStaleRooms();
  if (cleaned > 0) {
    app.log.info(`Cleaned up ${cleaned} stale rooms`);
  }
}, 60000); // Every minute

// Graceful shutdown
const shutdown = async (signal: string) => {
  app.log.info(`Received ${signal}, shutting down gracefully...`);

  // Stop accepting new connections
  io.close();

  // Stop matchmaking
  stopMatchmaking();

  // Clear cleanup interval
  clearInterval(cleanupInterval);

  // Close Redis connections
  await closeRedisConnections();

  // Close Fastify
  await app.close();

  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start server
try {
  await app.listen({ port: PORT, host: process.env.HOST || '0.0.0.0' });
  console.log(`
  ======================================
   Dirmegle Signaling Server
  ======================================
   Port:     ${PORT}
   Frontend: ${FRONTEND_ORIGIN}
   Health:   http://localhost:${PORT}/health
  ======================================
  `);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

export { app, io };
