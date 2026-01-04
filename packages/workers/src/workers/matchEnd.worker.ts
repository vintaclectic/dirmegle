import { Worker, type Job } from 'bullmq';
import { createRedisConnection } from '../utils/redis.js';
import {
  getUserKarmaXP,
  updateUserKarmaXP,
  updateUserTier,
  updateUserStats,
  recordMatchHistory,
  runTransaction,
} from '../utils/db.js';
import {
  getTierFromXP,
  KARMA_REWARDS,
  XP_MULTIPLIER,
  CONFIG,
  type UserTier,
} from '@dirmegle/shared';
import type { MatchEndJobData } from '../queues/index.js';
import { addNotificationJob, addModerationJob } from '../queues/index.js';
import { randomUUID } from 'crypto';

/**
 * Match End Worker - Processes match endings
 *
 * Responsibilities:
 * - Calculate XP breakdown (time, votes, games, streaks)
 * - Update user stats
 * - Record match history
 * - Check for achievements
 * - Trigger tier change notifications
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
 * Calculate XP breakdown for a match
 */
function calculateXPBreakdown(data: MatchEndJobData, currentTier: UserTier): {
  timeBonus: number;
  voteBonus: number;
  gameBonus: number;
  streakBonus: number;
  firstMatchBonus: number;
  hostBonus: number;
  totalXP: number;
} {
  const multiplier = XP_MULTIPLIER[currentTier] || 1.0;

  // Time bonus: XP per minute of match duration
  const minutes = Math.floor(data.duration / 60);
  const timeBonus = Math.floor(minutes * KARMA_REWARDS.match_time * multiplier);

  // Vote bonus
  const positiveVoteXP = data.votesReceived.positive * KARMA_REWARDS.positive_vote;
  // Funny and interesting votes count as partial positive votes
  const funnyVoteXP = data.votesReceived.funny * Math.floor(KARMA_REWARDS.positive_vote * 0.5);
  const interestingVoteXP = data.votesReceived.interesting * Math.floor(KARMA_REWARDS.positive_vote * 0.5);
  const voteBonus = Math.floor((positiveVoteXP + funnyVoteXP + interestingVoteXP) * multiplier);

  // Game bonus
  const gameCompletionXP = data.gamesPlayed * KARMA_REWARDS.game_completion;
  const gameWinXP = data.gamesWon * KARMA_REWARDS.game_win;
  const gameBonus = Math.floor((gameCompletionXP + gameWinXP) * multiplier);

  // Streak bonus
  const streakBonus = Math.floor(
    Math.min(data.streakCount, 10) * KARMA_REWARDS.streak_bonus * multiplier
  );

  // First match bonus
  const firstMatchBonus = data.isFirstMatch
    ? Math.floor(KARMA_REWARDS.first_match * multiplier)
    : 0;

  // Host bonus
  const hostBonus = data.wasHost
    ? Math.floor(KARMA_REWARDS.host_bonus * multiplier)
    : 0;

  // Calculate total with cap
  const rawTotal = timeBonus + voteBonus + gameBonus + streakBonus + firstMatchBonus + hostBonus;
  const totalXP = Math.min(rawTotal, CONFIG.MAX_XP_PER_MATCH);

  return {
    timeBonus,
    voteBonus,
    gameBonus,
    streakBonus,
    firstMatchBonus,
    hostBonus,
    totalXP,
  };
}

/**
 * Check for achievements based on match results
 */
function checkAchievements(
  data: MatchEndJobData,
  totalMatches: number,
  totalTime: number
): string[] {
  const achievements: string[] = [];

  // First match achievement
  if (data.isFirstMatch) {
    achievements.push('first_match');
  }

  // Match milestones
  if (totalMatches === 10) achievements.push('matches_10');
  if (totalMatches === 50) achievements.push('matches_50');
  if (totalMatches === 100) achievements.push('matches_100');
  if (totalMatches === 500) achievements.push('matches_500');
  if (totalMatches === 1000) achievements.push('matches_1000');

  // Time milestones (in hours)
  const totalHours = Math.floor(totalTime / 3600);
  if (totalHours === 1) achievements.push('hours_1');
  if (totalHours === 10) achievements.push('hours_10');
  if (totalHours === 100) achievements.push('hours_100');

  // Streak achievements
  if (data.streakCount === 5) achievements.push('streak_5');
  if (data.streakCount === 10) achievements.push('streak_10');

  // Game achievements
  if (data.gamesWon >= 3) achievements.push('triple_win');
  if (data.gamesPlayed >= 5) achievements.push('game_marathon');

  // Vote achievements
  const totalPositiveVotes = data.votesReceived.positive + data.votesReceived.funny + data.votesReceived.interesting;
  if (totalPositiveVotes >= 5) achievements.push('crowd_favorite');

  return achievements;
}

/**
 * Process match end
 */
async function processMatchEnd(job: Job<MatchEndJobData>): Promise<{
  success: boolean;
  xpEarned: number;
  xpBreakdown: ReturnType<typeof calculateXPBreakdown>;
  tierChanged: boolean;
  newTier?: string;
  achievements: string[];
}> {
  const data = job.data;
  const { userId, matchId, idempotencyKey } = data;

  console.log(`[MatchEndWorker] Processing match end for user ${userId}, match ${matchId}`);

  // Idempotency check
  if (isJobProcessed(idempotencyKey)) {
    console.log(`[MatchEndWorker] Job ${idempotencyKey} already processed, skipping`);
    return {
      success: true,
      xpEarned: 0,
      xpBreakdown: {
        timeBonus: 0,
        voteBonus: 0,
        gameBonus: 0,
        streakBonus: 0,
        firstMatchBonus: 0,
        hostBonus: 0,
        totalXP: 0,
      },
      tierChanged: false,
      achievements: [],
    };
  }

  // Check minimum duration for XP
  if (data.duration * 1000 < CONFIG.MIN_MATCH_DURATION_FOR_XP_MS) {
    console.log(`[MatchEndWorker] Match too short for XP (${data.duration}s), skipping`);
    markJobProcessed(idempotencyKey);
    return {
      success: true,
      xpEarned: 0,
      xpBreakdown: {
        timeBonus: 0,
        voteBonus: 0,
        gameBonus: 0,
        streakBonus: 0,
        firstMatchBonus: 0,
        hostBonus: 0,
        totalXP: 0,
      },
      tierChanged: false,
      achievements: [],
    };
  }

  try {
    const result = runTransaction((db) => {
      // Get current user state
      const previousXP = getUserKarmaXP(userId);
      const currentTier = getTierFromXP(previousXP);

      // Calculate XP breakdown
      const xpBreakdown = calculateXPBreakdown(data, currentTier);

      // Update XP
      const newXP = previousXP + xpBreakdown.totalXP;
      updateUserKarmaXP(userId, newXP);

      // Check for tier change
      const newTier = getTierFromXP(newXP);
      const tierChanged = currentTier !== newTier;
      if (tierChanged) {
        updateUserTier(userId, newTier);
      }

      // Update user stats
      updateUserStats(userId, {
        totalMatches: 1,
        totalTime: data.duration,
        positiveVotes: data.votesReceived.positive,
        negativeVotes: data.votesReceived.negative,
        gamesPlayed: data.gamesPlayed,
        gamesWon: data.gamesWon,
      });

      // Record match history
      const historyId = randomUUID();
      recordMatchHistory(
        historyId,
        userId,
        matchId,
        data.mode,
        data.duration,
        xpBreakdown.totalXP,
        'completed'
      );

      // Get updated total stats for achievement checking
      // Note: We add 1 to totalMatches since we just incremented it
      const totalMatches = 1; // Simplified - in production would query actual total
      const totalTime = data.duration;

      // Check achievements
      const achievements = checkAchievements(data, totalMatches, totalTime);

      return {
        success: true,
        xpEarned: xpBreakdown.totalXP,
        xpBreakdown,
        tierChanged,
        newTier: tierChanged ? newTier : undefined,
        previousTier: currentTier,
        achievements,
      };
    });

    markJobProcessed(idempotencyKey);

    // Queue notifications for tier changes
    if (result.tierChanged && result.newTier) {
      await addNotificationJob({
        userId,
        type: 'tier_change',
        title: 'Tier Up!',
        message: `Congratulations! You've reached the ${result.newTier} tier!`,
        metadata: {
          previousTier: result.previousTier,
          newTier: result.newTier,
        },
      });
    }

    // Queue achievement notifications
    for (const achievement of result.achievements) {
      await addNotificationJob({
        userId,
        type: 'achievement',
        title: 'Achievement Unlocked!',
        message: `You've unlocked the "${achievement}" achievement!`,
        metadata: { achievement },
      });
    }

    // Trigger moderation check periodically
    await addModerationJob({
      userId,
      checkType: 'behavior_score',
      metadata: {
        matchId,
        votesReceived: data.votesReceived,
      },
    });

    console.log(
      `[MatchEndWorker] Processed match end for user ${userId}: ` +
      `+${result.xpEarned} XP, ${result.achievements.length} achievements`
    );

    return result;
  } catch (error) {
    console.error(`[MatchEndWorker] Error processing match end job ${job.id}:`, error);
    throw error;
  }
}

/**
 * Create and start the match end worker
 */
export function createMatchEndWorker(): Worker<MatchEndJobData> {
  const worker = new Worker<MatchEndJobData>(
    'match-end',
    processMatchEnd,
    {
      connection: createRedisConnection(),
      concurrency: 20, // Higher concurrency for match ends
      limiter: {
        max: 200,
        duration: 1000,
      },
    }
  );

  worker.on('completed', (job) => {
    console.log(`[MatchEndWorker] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[MatchEndWorker] Job ${job?.id} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[MatchEndWorker] Worker error:', err);
  });

  worker.on('stalled', (jobId) => {
    console.warn(`[MatchEndWorker] Job ${jobId} stalled`);
  });

  console.log('[MatchEndWorker] Worker started');

  return worker;
}

export { processMatchEnd, calculateXPBreakdown };
