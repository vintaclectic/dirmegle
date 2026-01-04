/**
 * Karma Routes
 * Handles karma transactions, tier info, and karma-related queries
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { verifyJWT, type JWTPayload } from '../middleware/auth.js';
import {
  getKarmaTransactions,
  getTierInfo,
  getKarmaSummary,
} from '../services/karma.js';
import {
  KARMA_REWARDS,
  KARMA_PENALTIES,
  TIER_THRESHOLDS,
  TIER_UNLOCKS,
  XP_MULTIPLIER,
  MATCH_QUALITY_MULTIPLIER,
} from '@dirmegle/shared';
import type { KarmaReason, UserTier } from '@dirmegle/shared';

// Validation schemas
const transactionsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  reason: z
    .enum([
      'match_time',
      'positive_vote',
      'negative_vote',
      'game_completion',
      'game_win',
      'challenge_complete',
      'host_bonus',
      'streak_bonus',
      'report_received',
      'report_verified',
      'instant_skip',
      'rage_exit',
      'toxic_behavior',
      'daily_bonus',
      'first_match',
    ])
    .optional(),
});

/**
 * Register karma routes
 */
export async function karmaRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /api/karma/transactions
   * Get karma transaction history for current user
   */
  fastify.get<{ Querystring: { limit?: string; offset?: string; reason?: string } }>(
    '/api/karma/transactions',
    { preHandler: [verifyJWT] },
    async (request, reply) => {
      try {
        const payload = request.user as JWTPayload;
        const query = transactionsQuerySchema.parse(request.query);

        const result = getKarmaTransactions(payload.userId, {
          limit: query.limit,
          offset: query.offset,
          reason: query.reason as KarmaReason | undefined,
        });

        return reply.send({
          success: true,
          data: {
            transactions: result.transactions,
            total: result.total,
            limit: query.limit,
            offset: query.offset,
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
   * GET /api/karma/tier-info
   * Get detailed tier information for current user
   */
  fastify.get(
    '/api/karma/tier-info',
    { preHandler: [verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const payload = request.user as JWTPayload;

      const tierInfo = getTierInfo(payload.userId);

      if (!tierInfo) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found',
          },
        });
      }

      return reply.send({
        success: true,
        data: tierInfo,
      });
    }
  );

  /**
   * GET /api/karma/summary
   * Get karma summary statistics for current user
   */
  fastify.get(
    '/api/karma/summary',
    { preHandler: [verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const payload = request.user as JWTPayload;

      const summary = getKarmaSummary(payload.userId);

      if (!summary) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found',
          },
        });
      }

      return reply.send({
        success: true,
        data: summary,
      });
    }
  );

  /**
   * GET /api/karma/config
   * Get karma configuration (rewards, penalties, tiers)
   * Public endpoint for client-side display
   */
  fastify.get('/api/karma/config', async (_request: FastifyRequest, reply: FastifyReply) => {
    // Build tier definitions with all info
    const tiers = TIER_THRESHOLDS.map(threshold => ({
      tier: threshold.tier,
      minXP: threshold.minXP,
      maxXP: threshold.maxXP === Infinity ? null : threshold.maxXP,
      unlocks: TIER_UNLOCKS[threshold.tier],
      xpMultiplier: XP_MULTIPLIER[threshold.tier],
      matchQualityMultiplier: MATCH_QUALITY_MULTIPLIER[threshold.tier],
    }));

    return reply.send({
      success: true,
      data: {
        rewards: Object.entries(KARMA_REWARDS).map(([reason, amount]) => ({
          reason,
          amount,
          description: getReasonDescription(reason),
        })),
        penalties: Object.entries(KARMA_PENALTIES).map(([reason, amount]) => ({
          reason,
          amount,
          description: getReasonDescription(reason),
        })),
        tiers,
      },
    });
  });

  /**
   * GET /api/karma/tiers
   * Get all tier definitions
   * Public endpoint
   */
  fastify.get('/api/karma/tiers', async (_request: FastifyRequest, reply: FastifyReply) => {
    const tiers = TIER_THRESHOLDS.map(threshold => ({
      tier: threshold.tier,
      name: formatTierName(threshold.tier),
      minXP: threshold.minXP,
      maxXP: threshold.maxXP === Infinity ? null : threshold.maxXP,
      unlocks: TIER_UNLOCKS[threshold.tier],
      xpMultiplier: XP_MULTIPLIER[threshold.tier],
      matchQualityMultiplier: MATCH_QUALITY_MULTIPLIER[threshold.tier],
      color: getTierColor(threshold.tier),
    }));

    return reply.send({
      success: true,
      data: tiers,
    });
  });

  /**
   * GET /api/karma/progress
   * Get detailed progress towards next tier
   */
  fastify.get(
    '/api/karma/progress',
    { preHandler: [verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const payload = request.user as JWTPayload;

      const tierInfo = getTierInfo(payload.userId);

      if (!tierInfo) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'USER_NOT_FOUND',
            message: 'User not found',
          },
        });
      }

      // Calculate additional progress details
      const currentThreshold = TIER_THRESHOLDS.find(t => t.tier === tierInfo.currentTier);
      const nextThreshold = tierInfo.nextTier
        ? TIER_THRESHOLDS.find(t => t.tier === tierInfo.nextTier)
        : null;

      const progressInTier = currentThreshold
        ? tierInfo.karmaXP - currentThreshold.minXP
        : tierInfo.karmaXP;

      const tierRange = nextThreshold && currentThreshold
        ? nextThreshold.minXP - currentThreshold.minXP
        : null;

      return reply.send({
        success: true,
        data: {
          currentTier: {
            name: formatTierName(tierInfo.currentTier),
            tier: tierInfo.currentTier,
            color: getTierColor(tierInfo.currentTier),
            minXP: currentThreshold?.minXP ?? 0,
          },
          nextTier: tierInfo.nextTier
            ? {
                name: formatTierName(tierInfo.nextTier),
                tier: tierInfo.nextTier,
                color: getTierColor(tierInfo.nextTier),
                minXP: nextThreshold?.minXP ?? null,
                newUnlocks: TIER_UNLOCKS[tierInfo.nextTier],
              }
            : null,
          karmaXP: tierInfo.karmaXP,
          xpToNextTier: tierInfo.xpToNextTier,
          progressInTier,
          tierRange,
          progressPercent: tierInfo.tierProgress,
          xpMultiplier: tierInfo.xpMultiplier,
          isMaxTier: tierInfo.nextTier === null,
        },
      });
    }
  );
}

/**
 * Get human-readable description for karma reason
 */
function getReasonDescription(reason: string): string {
  const descriptions: Record<string, string> = {
    match_time: 'XP earned per minute in a match',
    positive_vote: 'Received a positive vote from another user',
    negative_vote: 'Received a negative vote from another user',
    game_completion: 'Completed a mini-game',
    game_win: 'Won a mini-game',
    challenge_complete: 'Completed a daily/weekly challenge',
    host_bonus: 'Bonus for hosting a party or topic room',
    streak_bonus: 'Bonus for consecutive matches',
    report_received: 'Penalty for being reported',
    report_verified: 'Penalty for verified report against you',
    instant_skip: 'Penalty for skipping within 10 seconds',
    rage_exit: 'Penalty for leaving a match abruptly',
    toxic_behavior: 'Penalty for toxic behavior',
    daily_bonus: 'Daily login bonus',
    first_match: 'Bonus for completing your first match',
  };
  return descriptions[reason] || reason;
}

/**
 * Format tier name for display
 */
function formatTierName(tier: UserTier): string {
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}

/**
 * Get tier color for UI
 */
function getTierColor(tier: UserTier): string {
  const colors: Record<UserTier, string> = {
    newbie: '#9CA3AF', // gray
    social: '#10B981', // green
    connector: '#3B82F6', // blue
    host: '#8B5CF6', // purple
    icon: '#F59E0B', // amber
    legend: '#EF4444', // red/gold
  };
  return colors[tier];
}

export default karmaRoutes;
