/**
 * JWT Authentication Middleware
 * Provides route authentication and user extraction
 */

import type { FastifyRequest, FastifyReply, FastifyInstance } from 'fastify';
import type { UserTier } from '@dirmegle/shared';
import { getDatabase, parseJsonField } from '../db/index.js';
import type { DbUser } from '../db/schema.js';

/**
 * JWT Payload structure
 */
export interface JWTPayload {
  userId: string;
  email: string;
  username: string;
  tier: UserTier;
  iat?: number;
  exp?: number;
}

/**
 * Authenticated request with user data
 */
export interface AuthenticatedRequest extends FastifyRequest {
  user: JWTPayload;
}

/**
 * Full user data from database (for internal use)
 */
export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string;
  karmaXP: number;
  tier: UserTier;
  avatarUrl: string | null;
  interests: string[];
  vibeTags: string[];
  moderationScore: number;
  cosmetics: {
    frameId?: string;
    badgeIds: string[];
    effectId?: string;
    themeId?: string;
  };
  stats: {
    totalMatches: number;
    totalTime: number;
    positiveVotes: number;
    negativeVotes: number;
    gamesPlayed: number;
    gamesWon: number;
    reportsReceived: number;
    reportsSubmitted: number;
  };
  createdAt: Date;
  lastActiveAt: Date;
}

/**
 * Verify JWT token and attach user to request
 * Use as a preHandler hook on protected routes
 */
export async function verifyJWT(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // Verify JWT token using Fastify JWT plugin
    await request.jwtVerify();

    // Update last active timestamp
    const payload = request.user as JWTPayload;
    const db = getDatabase();

    const updateStmt = db.prepare(`
      UPDATE users
      SET last_active_at = datetime('now')
      WHERE id = ?
    `);
    updateStmt.run(payload.userId);
  } catch (error) {
    reply.status(401).send({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Invalid or expired authentication token',
      },
    });
  }
}

/**
 * Optional JWT verification - doesn't fail if no token
 * Useful for routes that behave differently for authenticated users
 */
export async function optionalJWT(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    // Token is optional, continue without user
    (request as AuthenticatedRequest).user = undefined as unknown as JWTPayload;
  }
}

/**
 * Get full user data from database for authenticated request
 */
export function getAuthenticatedUser(request: FastifyRequest): AuthenticatedUser | null {
  const payload = request.user as JWTPayload | undefined;
  if (!payload?.userId) {
    return null;
  }

  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM users WHERE id = ?');
  const row = stmt.get(payload.userId) as DbUser | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    karmaXP: row.karma_xp,
    tier: row.tier as UserTier,
    avatarUrl: row.avatar_url,
    interests: parseJsonField<string[]>(row.interests, []),
    vibeTags: parseJsonField<string[]>(row.vibe_tags, []),
    moderationScore: row.moderation_score,
    cosmetics: parseJsonField(row.cosmetics, { badgeIds: [] }),
    stats: parseJsonField(row.stats, {
      totalMatches: 0,
      totalTime: 0,
      positiveVotes: 0,
      negativeVotes: 0,
      gamesPlayed: 0,
      gamesWon: 0,
      reportsReceived: 0,
      reportsSubmitted: 0,
    }),
    createdAt: new Date(row.created_at),
    lastActiveAt: new Date(row.last_active_at),
  };
}

/**
 * Require minimum tier for route access
 */
export function requireTier(minimumTier: UserTier) {
  const tierOrder: UserTier[] = ['newbie', 'social', 'connector', 'host', 'icon', 'legend'];
  const minimumIndex = tierOrder.indexOf(minimumTier);

  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const payload = request.user as JWTPayload | undefined;

    if (!payload) {
      reply.status(401).send({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        },
      });
      return;
    }

    const userTierIndex = tierOrder.indexOf(payload.tier);

    if (userTierIndex < minimumIndex) {
      reply.status(403).send({
        success: false,
        error: {
          code: 'INSUFFICIENT_TIER',
          message: `This feature requires ${minimumTier} tier or higher`,
          requiredTier: minimumTier,
          currentTier: payload.tier,
        },
      });
    }
  };
}

/**
 * Register auth decorators on Fastify instance
 */
export function registerAuthDecorators(fastify: FastifyInstance): void {
  // Decorate request with user getter
  fastify.decorateRequest('getAuthUser', function(this: FastifyRequest) {
    return getAuthenticatedUser(this);
  });
}
