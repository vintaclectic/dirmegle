/**
 * User Routes
 * Handles user profiles, updates, stats, and leaderboard
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { getDatabase, parseJsonField, stringifyJsonField } from '../db/index.js';
import { verifyJWT, type JWTPayload } from '../middleware/auth.js';
import type { DbUser } from '../db/schema.js';
import type { UserTier, UserStats, UserCosmetics, LeaderboardEntry } from '@dirmegle/shared';

// Social links validation schema
const socialLinksSchema = z.object({
  twitter: z.string().url().optional().or(z.literal('')),
  instagram: z.string().url().optional().or(z.literal('')),
  youtube: z.string().url().optional().or(z.literal('')),
  twitch: z.string().url().optional().or(z.literal('')),
  github: z.string().url().optional().or(z.literal('')),
  website: z.string().url().optional().or(z.literal('')),
}).partial();

// Validation schemas
const updateProfileSchema = z.object({
  username: z.string()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username must be at most 30 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores, and hyphens')
    .optional(),
  bio: z.string()
    .max(200, 'Bio must be at most 200 characters')
    .optional(),
  interests: z
    .array(z.string().min(1).max(50))
    .max(10, 'Maximum 10 interests allowed')
    .optional(),
  vibeTags: z
    .array(z.string().min(1).max(30))
    .max(5, 'Maximum 5 vibe tags allowed')
    .optional(),
  // Accept both regular URLs and data URLs (base64 images)
  avatarUrl: z.string()
    .refine(
      (val) => val.startsWith('data:image/') || val.startsWith('http://') || val.startsWith('https://'),
      { message: 'Must be a valid image URL or data URL' }
    )
    .optional()
    .nullable(),
  socialLinks: socialLinksSchema.optional(),
  sex: z.enum(['male', 'female']).optional(),
  country: z.string().min(2).max(100).optional(),
  countryCode: z.string().length(2).toUpperCase().optional(),
});

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const leaderboardQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  tier: z.enum(['newbie', 'social', 'connector', 'host', 'icon', 'legend']).optional(),
});

/**
 * Register user routes
 */
export async function userRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /api/users/:id/profile
   * Get public profile of a user
   */
  fastify.get(
    '/api/users/:id/profile',
    async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const { id } = request.params;
      const db = getDatabase();

      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUser | undefined;

      if (!user) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found',
          },
        });
      }

      const stats = parseJsonField<UserStats>(user.stats, {
        totalMatches: 0,
        totalTime: 0,
        positiveVotes: 0,
        negativeVotes: 0,
        gamesPlayed: 0,
        gamesWon: 0,
        reportsReceived: 0,
        reportsSubmitted: 0,
      });

      const cosmetics = parseJsonField<UserCosmetics>(user.cosmetics, { badgeIds: [] });

      // Return public profile (limited info)
      return reply.send({
        success: true,
        data: {
          id: user.id,
          username: user.username,
          avatarUrl: user.avatar_url,
          tier: user.tier,
          karmaXP: user.karma_xp,
          vibeTags: parseJsonField<string[]>(user.vibe_tags, []),
          cosmetics: {
            frameId: cosmetics.frameId,
            badgeIds: cosmetics.badgeIds,
            effectId: cosmetics.effectId,
          },
          stats: {
            totalMatches: stats.totalMatches,
            positiveVotes: stats.positiveVotes,
            gamesWon: stats.gamesWon,
          },
          createdAt: user.created_at,
        },
      });
    }
  );

  /**
   * PATCH /api/users/me
   * Update current user's profile
   */
  fastify.patch(
    '/api/users/me',
    { preHandler: [verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        const payload = request.user as JWTPayload;
        const body = updateProfileSchema.parse(request.body);
        const db = getDatabase();

        // Get current user
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId) as
          | DbUser
          | undefined;

        if (!user) {
          return reply.status(404).send({
            success: false,
            error: {
              code: 'USER_NOT_FOUND',
              message: 'User not found',
            },
          });
        }

        // Build update query dynamically
        const updates: string[] = [];
        const values: (string | null)[] = [];

        if (body.username !== undefined) {
          // Check if username is already taken by another user
          const existingUser = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(body.username, payload.userId);
          if (existingUser) {
            return reply.status(409).send({
              success: false,
              error: {
                code: 'USERNAME_TAKEN',
                message: 'This username is already taken',
              },
            });
          }
          updates.push('username = ?');
          values.push(body.username);
        }

        if (body.bio !== undefined) {
          updates.push('bio = ?');
          values.push(body.bio);
        }

        if (body.interests !== undefined) {
          updates.push('interests = ?');
          values.push(stringifyJsonField(body.interests));
        }

        if (body.vibeTags !== undefined) {
          updates.push('vibe_tags = ?');
          values.push(stringifyJsonField(body.vibeTags));
        }

        if (body.avatarUrl !== undefined) {
          updates.push('avatar_url = ?');
          values.push(body.avatarUrl);
        }

        if (body.socialLinks !== undefined) {
          // Filter out empty string values
          const filteredLinks = Object.fromEntries(
            Object.entries(body.socialLinks).filter(([, v]) => v && v.trim() !== '')
          );
          updates.push('social_links = ?');
          values.push(stringifyJsonField(filteredLinks));
        }

        if (body.sex !== undefined) {
          updates.push('sex = ?');
          values.push(body.sex);
        }

        if (body.country !== undefined) {
          updates.push('country = ?');
          values.push(body.country);
        }

        if (body.countryCode !== undefined) {
          updates.push('country_code = ?');
          values.push(body.countryCode.toUpperCase());
        }

        if (updates.length === 0) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'NO_UPDATES',
              message: 'No valid fields to update',
            },
          });
        }

        // Add updated_at
        updates.push("last_active_at = datetime('now')");
        values.push(payload.userId);

        const updateStmt = db.prepare(`
          UPDATE users
          SET ${updates.join(', ')}
          WHERE id = ?
        `);
        updateStmt.run(...values);

        // Get updated user
        const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId) as DbUser;

        return reply.send({
          success: true,
          data: {
            id: updatedUser.id,
            username: updatedUser.username,
            email: updatedUser.email,
            avatarUrl: updatedUser.avatar_url,
            bio: updatedUser.bio || '',
            interests: parseJsonField<string[]>(updatedUser.interests, []),
            vibeTags: parseJsonField<string[]>(updatedUser.vibe_tags, []),
            socialLinks: parseJsonField<Record<string, string>>(updatedUser.social_links, {}),
            karmaXP: updatedUser.karma_xp,
            tier: updatedUser.tier,
            sex: updatedUser.sex || null,
            country: updatedUser.country || null,
            countryCode: updatedUser.country_code || null,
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
    }
  );

  /**
   * GET /api/users/me/stats
   * Get detailed stats for current user
   */
  fastify.get(
    '/api/users/me/stats',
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
            message: 'User not found',
          },
        });
      }

      const stats = parseJsonField<UserStats>(user.stats, {
        totalMatches: 0,
        totalTime: 0,
        positiveVotes: 0,
        negativeVotes: 0,
        gamesPlayed: 0,
        gamesWon: 0,
        reportsReceived: 0,
        reportsSubmitted: 0,
      });

      // Calculate derived stats
      const winRate = stats.gamesPlayed > 0
        ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100)
        : 0;

      const positivityRate = (stats.positiveVotes + stats.negativeVotes) > 0
        ? Math.round((stats.positiveVotes / (stats.positiveVotes + stats.negativeVotes)) * 100)
        : 100;

      const averageMatchDuration = stats.totalMatches > 0
        ? Math.round(stats.totalTime / stats.totalMatches / 60) // in minutes
        : 0;

      // Get recent karma transactions
      const recentKarma = db
        .prepare(`
          SELECT SUM(amount) as total
          FROM karma_transactions
          WHERE user_id = ? AND created_at > datetime('now', '-7 days')
        `)
        .get(payload.userId) as { total: number | null };

      // Get rank
      const rankResult = db
        .prepare(`
          SELECT COUNT(*) + 1 as rank
          FROM users
          WHERE karma_xp > ?
        `)
        .get(user.karma_xp) as { rank: number };

      return reply.send({
        success: true,
        data: {
          ...stats,
          winRate,
          positivityRate,
          averageMatchDuration,
          weeklyKarmaGain: recentKarma.total || 0,
          globalRank: rankResult.rank,
          karmaXP: user.karma_xp,
          tier: user.tier,
          moderationScore: user.moderation_score,
        },
      });
    }
  );

  /**
   * GET /api/leaderboard
   * Get karma leaderboard
   */
  fastify.get(
    '/api/leaderboard',
    async (
      request: FastifyRequest<{ Querystring: { limit?: string; tier?: string } }>,
      reply: FastifyReply
    ) => {
      try {
        const query = leaderboardQuerySchema.parse(request.query);
        const db = getDatabase();

        let sql = `
          SELECT id, username, avatar_url, karma_xp, tier
          FROM users
        `;
        const params: (string | number)[] = [];

        if (query.tier) {
          sql += ' WHERE tier = ?';
          params.push(query.tier);
        }

        sql += ' ORDER BY karma_xp DESC LIMIT ?';
        params.push(query.limit);

        const users = db.prepare(sql).all(...params) as Array<{
          id: string;
          username: string;
          avatar_url: string | null;
          karma_xp: number;
          tier: string;
        }>;

        const leaderboard: LeaderboardEntry[] = users.map((user, index) => ({
          rank: index + 1,
          odificuserId: user.id,
          username: user.username,
          avatarUrl: user.avatar_url || undefined,
          karmaXP: user.karma_xp,
          tier: user.tier as UserTier,
        }));

        // Get total user count
        let countSql = 'SELECT COUNT(*) as total FROM users';
        const countParams: string[] = [];
        if (query.tier) {
          countSql += ' WHERE tier = ?';
          countParams.push(query.tier);
        }
        const totalResult = db.prepare(countSql).get(...countParams) as { total: number };

        return reply.send({
          success: true,
          data: {
            leaderboard,
            total: totalResult.total,
            tier: query.tier || null,
          },
        });
      } catch (error) {
        if (error instanceof z.ZodError) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Invalid query parameters',
              details: error.errors,
            },
          });
        }
        throw error;
      }
    }
  );

  /**
   * GET /api/users/me/rank
   * Get current user's rank on leaderboard
   */
  fastify.get(
    '/api/users/me/rank',
    { preHandler: [verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const payload = request.user as JWTPayload;
      const db = getDatabase();

      const user = db.prepare('SELECT karma_xp, tier FROM users WHERE id = ?').get(payload.userId) as
        | Pick<DbUser, 'karma_xp' | 'tier'>
        | undefined;

      if (!user) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found',
          },
        });
      }

      // Global rank
      const globalRank = db
        .prepare('SELECT COUNT(*) + 1 as rank FROM users WHERE karma_xp > ?')
        .get(user.karma_xp) as { rank: number };

      // Tier rank
      const tierRank = db
        .prepare('SELECT COUNT(*) + 1 as rank FROM users WHERE tier = ? AND karma_xp > ?')
        .get(user.tier, user.karma_xp) as { rank: number };

      // Total users
      const totalUsers = db.prepare('SELECT COUNT(*) as total FROM users').get() as { total: number };

      // Users in tier
      const tierUsers = db
        .prepare('SELECT COUNT(*) as total FROM users WHERE tier = ?')
        .get(user.tier) as { total: number };

      return reply.send({
        success: true,
        data: {
          globalRank: globalRank.rank,
          totalUsers: totalUsers.total,
          tierRank: tierRank.rank,
          tierTotal: tierUsers.total,
          tier: user.tier,
          karmaXP: user.karma_xp,
          percentile: Math.round(((totalUsers.total - globalRank.rank) / totalUsers.total) * 100),
        },
      });
    }
  );

  /**
   * GET /api/users/search
   * Search users by username
   */
  fastify.get(
    '/api/users/search',
    async (
      request: FastifyRequest<{ Querystring: { q?: string; limit?: string; offset?: string } }>,
      reply: FastifyReply
    ) => {
      const { q } = request.query;

      if (!q || q.length < 2) {
        return reply.status(400).send({
          success: false,
          error: {
            code: 'INVALID_QUERY',
            message: 'Search query must be at least 2 characters',
          },
        });
      }

      const pagination = paginationSchema.parse(request.query);
      const db = getDatabase();

      const users = db
        .prepare(`
          SELECT id, username, avatar_url, karma_xp, tier
          FROM users
          WHERE username LIKE ?
          ORDER BY karma_xp DESC
          LIMIT ? OFFSET ?
        `)
        .all(`%${q}%`, pagination.limit, pagination.offset) as Array<{
          id: string;
          username: string;
          avatar_url: string | null;
          karma_xp: number;
          tier: string;
        }>;

      const totalResult = db
        .prepare('SELECT COUNT(*) as total FROM users WHERE username LIKE ?')
        .get(`%${q}%`) as { total: number };

      return reply.send({
        success: true,
        data: {
          users: users.map(user => ({
            id: user.id,
            username: user.username,
            avatarUrl: user.avatar_url,
            karmaXP: user.karma_xp,
            tier: user.tier as UserTier,
          })),
          total: totalResult.total,
          limit: pagination.limit,
          offset: pagination.offset,
        },
      });
    }
  );
}

export default userRoutes;
