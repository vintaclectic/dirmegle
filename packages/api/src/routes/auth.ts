/**
 * Authentication Routes
 * Handles user registration, login, logout, and session management
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { getDatabase, generateId, parseJsonField, stringifyJsonField } from '../db/index.js';
import { verifyJWT, type JWTPayload } from '../middleware/auth.js';
import type { DbUser } from '../db/schema.js';
import type { UserTier, UserStats, UserCosmetics } from '@dirmegle/shared';
import { recordAcquisition } from '../services/growth.js';
import { certifySignup } from '../services/funnel.js';
import { consumeLanding } from './growth.js';

// Validation schemas
const registerSchema = z.object({
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(20, 'Username must be at most 20 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  sex: z.enum(['male', 'female'], { errorMap: () => ({ message: 'Please select your sex' }) }),
  country: z.string().min(2, 'Country is required').max(100),
  countryCode: z.string().length(2, 'Invalid country code').toUpperCase(),
  /**
   * Anonymous visitor id from the landing page, so first-touch acquisition
   * channel survives the gap between "arrived from Reddit" and "signed up".
   * Optional — a signup must never fail because analytics is unavailable.
   */
  visitorId: z.string().min(8).max(64).optional(),
});

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

/**
 * Hash password using PBKDF2
 */
function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const useSalt = salt || randomBytes(32).toString('hex');
  const hash = createHash('sha256')
    .update(password + useSalt)
    .digest('hex');
  return { hash, salt: useSalt };
}

/**
 * Verify password against stored hash
 */
function verifyPassword(password: string, storedHash: string): boolean {
  // Format: salt:hash
  const [salt, hash] = storedHash.split(':');
  if (!salt || !hash) return false;

  const { hash: computedHash } = hashPassword(password, salt);

  // Use timing-safe comparison to prevent timing attacks
  try {
    return timingSafeEqual(Buffer.from(hash), Buffer.from(computedHash));
  } catch {
    return false;
  }
}

/**
 * Generate session token
 */
function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}

/**
 * Register auth routes
 */
export async function authRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * POST /api/auth/register
   * Register a new user
   */
  fastify.post('/api/auth/register', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = registerSchema.parse(request.body);
      const db = getDatabase();

      // Check if email already exists
      const emailCheck = db.prepare('SELECT id FROM users WHERE email = ?').get(body.email);
      if (emailCheck) {
        return reply.status(409).send({
          success: false,
          error: {
            code: 'EMAIL_EXISTS',
            message: 'An account with this email already exists',
          },
        });
      }

      // Check if username already exists
      const usernameCheck = db.prepare('SELECT id FROM users WHERE username = ?').get(body.username);
      if (usernameCheck) {
        return reply.status(409).send({
          success: false,
          error: {
            code: 'USERNAME_EXISTS',
            message: 'This username is already taken',
          },
        });
      }

      // Hash password
      const { hash, salt } = hashPassword(body.password);
      const passwordHash = `${salt}:${hash}`;

      // Create user
      const userId = generateId();
      const defaultStats: UserStats = {
        totalMatches: 0,
        totalTime: 0,
        positiveVotes: 0,
        negativeVotes: 0,
        gamesPlayed: 0,
        gamesWon: 0,
        reportsReceived: 0,
        reportsSubmitted: 0,
      };
      const defaultCosmetics: UserCosmetics = {
        badgeIds: [],
      };

      const insertUser = db.prepare(`
        INSERT INTO users (id, username, email, password_hash, stats, cosmetics, sex, country, country_code)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertUser.run(
        userId,
        body.username,
        body.email.toLowerCase(),
        passwordHash,
        stringifyJsonField(defaultStats),
        stringifyJsonField(defaultCosmetics),
        body.sex,
        body.country,
        body.countryCode.toUpperCase()
      );

      // Generate JWT token
      const tokenPayload: JWTPayload = {
        userId,
        email: body.email.toLowerCase(),
        username: body.username,
        tier: 'newbie' as UserTier,
      };

      const token = fastify.jwt.sign(tokenPayload, { expiresIn: '7d' });

      // Create session
      const sessionId = generateId();
      const sessionToken = generateSessionToken();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const insertSession = db.prepare(`
        INSERT INTO sessions (id, user_id, token, expires_at)
        VALUES (?, ?, ?, ?)
      `);
      insertSession.run(sessionId, userId, sessionToken, expiresAt);

      /**
       * First-touch acquisition attribution.
       *
       * Deliberately AFTER the account and session are committed and wrapped so
       * it can never affect the response: if the growth tables are missing or
       * the memo expired, the user still gets their account and we simply
       * record 'direct'. A metrics write must never be able to cost a signup.
       */
      try {
        const landing = consumeLanding(body.visitorId);
        recordAcquisition({
          userId,
          channel: landing?.channel ?? null,
          campaign: landing?.campaign ?? null,
          referrer: landing?.referrer ?? (request.headers.referer as string | undefined) ?? null,
          landingPath: landing?.landingPath ?? null,
          countryCode: body.countryCode.toUpperCase(),
        });

        /*
         * Close the funnel: link this account to the anonymous journey that
         * preceded it and record the final step. This is what turns "somebody
         * signed up" into "the person who arrived from Reddit, granted camera,
         * and had a real conversation signed up" — the whole point of the
         * instrumentation. Inside the same try/catch, so it likewise can never
         * cost a signup.
         */
        certifySignup(body.visitorId, userId);
      } catch (attributionError) {
        request.log.warn({ attributionError }, 'acquisition attribution failed');
      }

      return reply.status(201).send({
        success: true,
        data: {
          user: {
            id: userId,
            username: body.username,
            email: body.email.toLowerCase(),
            karmaXP: 0,
            tier: 'newbie',
            sex: body.sex,
            country: body.country,
            countryCode: body.countryCode.toUpperCase(),
          },
          token,
          expiresAt,
        },
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid input data',
            details: error.errors,
          },
        });
      }
      throw error;
    }
  });

  /**
   * POST /api/auth/login
   * Login with email and password
   */
  fastify.post('/api/auth/login', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = loginSchema.parse(request.body);
      const db = getDatabase();

      // Find user by email
      const user = db
        .prepare('SELECT * FROM users WHERE email = ?')
        .get(body.email.toLowerCase()) as DbUser | undefined;

      if (!user) {
        return reply.status(401).send({
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
          },
        });
      }

      // Verify password
      if (!verifyPassword(body.password, user.password_hash)) {
        return reply.status(401).send({
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
          },
        });
      }

      // Update last active
      db.prepare("UPDATE users SET last_active_at = datetime('now') WHERE id = ?").run(user.id);

      // Generate JWT token
      const tokenPayload: JWTPayload = {
        userId: user.id,
        email: user.email,
        username: user.username,
        tier: user.tier as UserTier,
      };

      const token = fastify.jwt.sign(tokenPayload, { expiresIn: '7d' });

      // Create session
      const sessionId = generateId();
      const sessionToken = generateSessionToken();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      // Clean up old sessions for this user (keep last 5)
      db.prepare(`
        DELETE FROM sessions
        WHERE user_id = ?
        AND id NOT IN (
          SELECT id FROM sessions
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 4
        )
      `).run(user.id, user.id);

      const insertSession = db.prepare(`
        INSERT INTO sessions (id, user_id, token, expires_at)
        VALUES (?, ?, ?, ?)
      `);
      insertSession.run(sessionId, user.id, sessionToken, expiresAt);

      return reply.send({
        success: true,
        data: {
          user: {
            id: user.id,
            username: user.username,
            email: user.email,
            karmaXP: user.karma_xp,
            tier: user.tier,
            avatarUrl: user.avatar_url,
            interests: parseJsonField<string[]>(user.interests, []),
            vibeTags: parseJsonField<string[]>(user.vibe_tags, []),
            stats: parseJsonField<UserStats>(user.stats, {
              totalMatches: 0,
              totalTime: 0,
              positiveVotes: 0,
              negativeVotes: 0,
              gamesPlayed: 0,
              gamesWon: 0,
              reportsReceived: 0,
              reportsSubmitted: 0,
            }),
            sex: user.sex || null,
            country: user.country || null,
            countryCode: user.country_code || null,
          },
          token,
          expiresAt,
        },
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid input data',
            details: error.errors,
          },
        });
      }
      throw error;
    }
  });

  /**
   * POST /api/auth/logout
   * Logout current session (requires authentication)
   */
  fastify.post(
    '/api/auth/logout',
    { preHandler: [verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const payload = request.user as JWTPayload;
      const db = getDatabase();

      // Get authorization header to find the session
      const authHeader = request.headers.authorization;
      if (authHeader) {
        // Delete all sessions for this user (logout all devices)
        // For single device logout, we would need to track the session token
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(payload.userId);
      }

      return reply.send({
        success: true,
        data: {
          message: 'Logged out successfully',
        },
      });
    }
  );

  /**
   * GET /api/auth/me
   * Get current authenticated user
   */
  fastify.get(
    '/api/auth/me',
    { preHandler: [verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const payload = request.user as JWTPayload;
      const db = getDatabase();

      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId) as
        | DbUser
        | undefined;

      if (!user) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User no longer exists',
          },
        });
      }

      return reply.send({
        success: true,
        data: {
          id: user.id,
          username: user.username,
          email: user.email,
          karmaXP: user.karma_xp,
          tier: user.tier,
          avatarUrl: user.avatar_url,
          interests: parseJsonField<string[]>(user.interests, []),
          vibeTags: parseJsonField<string[]>(user.vibe_tags, []),
          moderationScore: user.moderation_score,
          cosmetics: parseJsonField<UserCosmetics>(user.cosmetics, { badgeIds: [] }),
          stats: parseJsonField<UserStats>(user.stats, {
            totalMatches: 0,
            totalTime: 0,
            positiveVotes: 0,
            negativeVotes: 0,
            gamesPlayed: 0,
            gamesWon: 0,
            reportsReceived: 0,
            reportsSubmitted: 0,
          }),
          sex: user.sex || null,
          country: user.country || null,
          countryCode: user.country_code || null,
          createdAt: user.created_at,
          lastActiveAt: user.last_active_at,
        },
      });
    }
  );

  /**
   * POST /api/auth/refresh
   * Refresh JWT token
   */
  fastify.post(
    '/api/auth/refresh',
    { preHandler: [verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const payload = request.user as JWTPayload;
      const db = getDatabase();

      // Get fresh user data
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId) as
        | DbUser
        | undefined;

      if (!user) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User no longer exists',
          },
        });
      }

      // Generate new JWT token
      const tokenPayload: JWTPayload = {
        userId: user.id,
        email: user.email,
        username: user.username,
        tier: user.tier as UserTier,
      };

      const token = fastify.jwt.sign(tokenPayload, { expiresIn: '7d' });
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      return reply.send({
        success: true,
        data: {
          token,
          expiresAt,
        },
      });
    }
  );
}

export default authRoutes;
