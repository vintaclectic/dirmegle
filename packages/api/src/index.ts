/**
 * Dirmegle API Server
 * Main entry point for the Fastify backend
 */

// MUST STAY THE FIRST IMPORT. Modules below (services/billing.ts,
// routes/ice.ts) snapshot process.env into consts at module top-level, and ESM
// evaluates imports in order — so the .env has to be loaded by an *imported
// module*, not by a statement in this file, which would run too late.
import { assertProductionSecrets, envLoaded, envPath } from './env.js';

import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { CONFIG } from '@dirmegle/shared';
import { initDatabase, closeDatabase } from './db/index.js';
import { registerAuthDecorators } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import oauthRoutes from './routes/oauth.js';
import userRoutes from './routes/users.js';
import karmaRoutes from './routes/karma.js';
import notificationRoutes from './routes/notifications.js';
import contactRoutes from './routes/contact.js';
import karmaBlindRoutes from './routes/karma-blind.js';
import monetizationRoutes from './routes/monetization.js';
import billingRoutes from './routes/billing.js';
import iceRoutes from './routes/ice.js';
import referralRoutes from './routes/referral.js';
import growthRoutes from './routes/growth.js';
import internalMatchRoutes from './routes/internal-matches.js';
import safetyRoutes from './routes/safety.js';
import { startGrowthScheduler, stopGrowthScheduler } from './services/growth-scheduler.js';

// Environment configuration
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : CONFIG.API_PORT;
const HOST = process.env.HOST || '0.0.0.0';
// The dev fallback is deliberately kept for local work, but production refuses
// to boot without a real secret (see assertProductionSecrets). A predictable
// JWT secret in production lets anyone forge a token for any account.
const JWT_SECRET = process.env.JWT_SECRET || 'dirmegle-dev-secret-change-in-production';
const NODE_ENV = process.env.NODE_ENV || 'development';
const FRONTEND_URL = process.env.FRONTEND_URL || `http://localhost:${CONFIG.FRONTEND_PORT}`;

/**
 * Create and configure Fastify instance
 */
async function buildServer() {
  const isDev = NODE_ENV !== 'production';

  // Pretty logging is a convenience, and it must never be able to stop the
  // server from starting.
  //
  // `transport` makes pino spawn a worker thread that loads pino-pretty. On a
  // WSL 9P mount (the repo lives under /mnt/c) that worker can block forever
  // resolving its module, and because the logger is constructed BEFORE the
  // first log line is written, the process hangs having printed absolutely
  // nothing — no error, no stack, no "Initializing database". It just sits
  // there while pm2 reports the process "online" and the port never binds.
  // That failure is near-impossible to diagnose from the symptom alone.
  //
  // So the transport is opt-in (PRETTY_LOGS=1) rather than the dev default.
  // Plain JSON logs are the safe default everywhere: identical information,
  // zero worker threads, and it always starts.
  const usePrettyLogs = process.env.PRETTY_LOGS === '1';

  const fastify = Fastify({
    logger: usePrettyLogs
      ? {
          level: process.env.LOG_LEVEL || 'debug',
          transport: {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'HH:MM:ss Z',
              ignore: 'pid,hostname',
            },
          },
        }
      : {
          level: process.env.LOG_LEVEL || (isDev ? 'debug' : 'info'),
        },
    trustProxy: true,
  });

  // Register CORS
  //
  // The production origins are listed explicitly rather than relying on
  // FRONTEND_URL alone: if that env var is unset (or set to a localhost dev
  // default), every real browser request from dirmegle.com is refused by CORS
  // and the site looks completely broken while the API reports itself healthy.
  // Extra origins can be appended via CORS_ORIGINS (comma-separated).
  const extraOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  await fastify.register(cors, {
    origin: [
      FRONTEND_URL,
      'https://dirmegle.com',
      'https://www.dirmegle.com',
      // Live public home while the dirmegle.com zone sits in a Cloudflare
      // account this machine cannot write to. Listed alongside the apex so the
      // eventual cutover needs no code change.
      'https://dirmegle.vintaclectic.com',
      'http://localhost:4502',
      'http://127.0.0.1:4502',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      ...extraOrigins,
    ],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['X-Total-Count', 'X-Page', 'X-Per-Page'],
    maxAge: 86400, // 24 hours
  });

  // Register JWT
  await fastify.register(jwt, {
    secret: JWT_SECRET,
    sign: {
      algorithm: 'HS256',
      expiresIn: '7d',
    },
    verify: {
      algorithms: ['HS256'],
    },
  });

  // Register Rate Limiting
  await fastify.register(rateLimit, {
    max: NODE_ENV === 'development' ? 1000 : 100, // requests per window
    timeWindow: '1 minute',
    errorResponseBuilder: (_request, context) => ({
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Too many requests. Please try again in ${Math.ceil(context.ttl / 1000)} seconds.`,
        retryAfter: Math.ceil(context.ttl / 1000),
      },
    }),
    keyGenerator: (request) => {
      // Use user ID if authenticated, otherwise IP
      const user = request.user as { userId?: string } | undefined;
      // Cloudflare sets cf-connecting-ip itself; the leftmost X-Forwarded-For
      // entry (request.ip under trustProxy) is whatever the client typed.
      const cfIp = request.headers['cf-connecting-ip'];
      return user?.userId || (typeof cfIp === 'string' ? cfIp : request.ip);
    },
    // Stripe delivers webhooks from a small pool of IPs and retries in bursts
    // (a backlog replay can exceed 100/min from one address). Throttling that
    // drops payment events, so the signed webhook is exempt — its signature
    // check is a stronger gate than a rate limit anyway.
    allowList: (request) => request.url.startsWith('/api/billing/webhook'),
  });

  // Register WebSocket support
  await fastify.register(websocket, {
    options: {
      maxPayload: 1048576, // 1MB
      clientTracking: true,
    },
  });

  // Register auth decorators
  registerAuthDecorators(fastify);

  // Global error handler
  fastify.setErrorHandler((error, _request, reply) => {
    fastify.log.error(error);
    const err = error as { code?: string; statusCode?: number; message?: string; stack?: string; validation?: unknown };

    // Handle JWT errors
    if (err.code === 'FST_JWT_NO_AUTHORIZATION_IN_HEADER') {
      return reply.status(401).send({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      });
    }

    if (err.code === 'FST_JWT_AUTHORIZATION_TOKEN_EXPIRED') {
      return reply.status(401).send({
        success: false,
        error: {
          code: 'TOKEN_EXPIRED',
          message: 'Authentication token has expired',
        },
      });
    }

    if (err.code === 'FST_JWT_AUTHORIZATION_TOKEN_INVALID') {
      return reply.status(401).send({
        success: false,
        error: {
          code: 'INVALID_TOKEN',
          message: 'Invalid authentication token',
        },
      });
    }

    // Handle validation errors
    if (err.validation) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request data',
          details: err.validation,
        },
      });
    }

    // Default error response
    const statusCode = err.statusCode || 500;
    return reply.status(statusCode).send({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: NODE_ENV === 'production' ? 'An unexpected error occurred' : err.message,
        ...(NODE_ENV !== 'production' && { stack: err.stack }),
      },
    });
  });

  // Health check endpoint
  fastify.get('/health', async (_request, reply) => {
    return reply.send({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: '1.0.0',
        environment: NODE_ENV,
      },
    });
  });

  // API info endpoint
  fastify.get('/api', async (_request, reply) => {
    return reply.send({
      success: true,
      data: {
        name: 'Dirmegle API',
        version: '1.0.0',
        description: 'Backend API for Dirmegle social discovery platform',
        endpoints: {
          health: '/health',
          auth: '/api/auth/*',
          users: '/api/users/*',
          karma: '/api/karma/*',
          leaderboard: '/api/leaderboard',
          monetization: '/api/monetization/*',
        },
      },
    });
  });

  // Register route plugins
  await fastify.register(authRoutes);
  await fastify.register(oauthRoutes);
  await fastify.register(userRoutes);
  await fastify.register(karmaRoutes);
  await fastify.register(notificationRoutes);
  await fastify.register(contactRoutes);
  await fastify.register(karmaBlindRoutes);
  await fastify.register(monetizationRoutes);
  await fastify.register(billingRoutes);
  await fastify.register(iceRoutes);
  await fastify.register(referralRoutes);
  await fastify.register(growthRoutes);
  await fastify.register(internalMatchRoutes);
  await fastify.register(safetyRoutes);

  return fastify;
}

/**
 * Start the server
 */
async function start() {
  let server;

  // Emitted before ANY other work so that a boot which dies or wedges still
  // leaves evidence of how far it got. stderr is unbuffered when piped, unlike
  // stdout, so this survives a hard kill.
  console.error(
    `[boot] node=${process.version} NODE_ENV=${NODE_ENV} port=${PORT} ` +
      `env=${envLoaded ? envPath : 'ambient (no .env found)'}`
  );

  try {
    // Fail closed before anything else: booting production on a default JWT
    // secret is worse than not booting at all.
    assertProductionSecrets();

    // Initialize database
    console.error('[boot] initializing database');
    initDatabase();

    // Build and start server
    console.error('[boot] building server');
    server = await buildServer();

    console.error(`[boot] binding ${HOST}:${PORT}`);
    await server.listen({ port: PORT, host: HOST });
    console.error('[boot] listening');

    /**
     * Growth heartbeat — starts AFTER listen() so a sampling failure can never
     * prevent the server from accepting traffic. Concurrency history is
     * valuable; serving requests is essential.
     */
    startGrowthScheduler();

    console.log(`
  ╔════════════════════════════════════════════════════════════╗
  ║                                                            ║
  ║   Dirmegle API Server                                      ║
  ║                                                            ║
  ║   Port: ${PORT}                                              ║
  ║   Environment: ${NODE_ENV.padEnd(42)}║
  ║   Frontend URL: ${FRONTEND_URL.padEnd(40)}║
  ║                                                            ║
  ║   Endpoints:                                               ║
  ║   - Health:      GET  /health                              ║
  ║   - Auth:        POST /api/auth/register                   ║
  ║   - Auth:        POST /api/auth/login                      ║
  ║   - Auth:        POST /api/auth/logout                     ║
  ║   - Auth:        GET  /api/auth/me                         ║
  ║   - Users:       GET  /api/users/:id/profile               ║
  ║   - Users:       PATCH /api/users/me                       ║
  ║   - Users:       GET  /api/users/me/stats                  ║
  ║   - Leaderboard: GET  /api/leaderboard                     ║
  ║   - Karma:       GET  /api/karma/transactions              ║
  ║   - Karma:       GET  /api/karma/tier-info                 ║
  ║                                                            ║
  ╚════════════════════════════════════════════════════════════╝
    `);
  } catch (error) {
    // EADDRINUSE is by far the most common start failure in practice (a pm2
    // instance is already serving, or a previous run was killed without
    // releasing the port). The raw stack tells you nothing useful, so name the
    // cause and the fix instead.
    if ((error as NodeJS.ErrnoException)?.code === 'EADDRINUSE') {
      console.error(
        `[Server] Port ${PORT} is already in use — another API instance is ` +
          `running. This is usually the pm2 process 'dirmegle-api'. ` +
          `Check with:  pm2 list   /   ss -ltnp | grep ${PORT}`
      );
      process.exit(1);
    }

    console.error('[Server] Failed to start:', error);
    process.exit(1);
  }

  // Graceful shutdown handlers
  const shutdown = async (signal: string) => {
    console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);

    try {
      // Stop the sampler BEFORE closing the DB, or an in-flight tick would try
      // to write to a closed handle and throw during shutdown.
      stopGrowthScheduler();

      if (server) {
        await server.close();
        console.log('[Server] HTTP server closed');
      }

      closeDatabase();
      console.log('[Server] Database connection closed');

      console.log('[Server] Shutdown complete');
      process.exit(0);
    } catch (error) {
      console.error('[Server] Error during shutdown:', error);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Handle uncaught errors
  process.on('uncaughtException', (error) => {
    console.error('[Server] Uncaught exception:', error);
    shutdown('uncaughtException');
  });

  process.on('unhandledRejection', (reason, promise) => {
    console.error('[Server] Unhandled rejection at:', promise, 'reason:', reason);
    shutdown('unhandledRejection');
  });
}

// Start the server
start();
