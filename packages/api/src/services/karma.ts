/**
 * Karma XP Service
 * Handles karma transactions, tier calculations, and tier-up events
 */

import type { UserTier, KarmaReason } from '@dirmegle/shared';
import {
  KARMA_REWARDS,
  KARMA_PENALTIES,
  TIER_THRESHOLDS,
  TIER_UNLOCKS,
  XP_MULTIPLIER,
  getTierFromXP,
  getXPForNextTier,
} from '@dirmegle/shared';
import { getDatabase, generateId, parseJsonField, stringifyJsonField } from '../db/index.js';
import type { DbUser, DbKarmaTransaction } from '../db/schema.js';

/**
 * Result of a karma operation
 */
export interface KarmaOperationResult {
  success: boolean;
  newKarmaXP: number;
  previousKarmaXP: number;
  change: number;
  newTier: UserTier;
  previousTier: UserTier;
  tierChanged: boolean;
  transactionId: string;
  xpToNextTier: number | null;
}

/**
 * Tier information for a user
 */
export interface TierInfo {
  currentTier: UserTier;
  karmaXP: number;
  xpToNextTier: number | null;
  nextTier: UserTier | null;
  currentTierUnlocks: string[];
  allUnlocks: string[];
  xpMultiplier: number;
  tierProgress: number; // 0-100 percentage to next tier
}

/**
 * Add karma XP to a user
 */
export function addKarma(
  userId: string,
  amount: number,
  reason: KarmaReason,
  metadata?: Record<string, unknown>
): KarmaOperationResult {
  const db = getDatabase();

  // Get current user data
  const userStmt = db.prepare('SELECT * FROM users WHERE id = ?');
  const user = userStmt.get(userId) as DbUser | undefined;

  if (!user) {
    throw new Error(`User not found: ${userId}`);
  }

  const previousKarmaXP = user.karma_xp;
  const previousTier = user.tier as UserTier;

  // Apply tier multiplier to rewards
  const multiplier = XP_MULTIPLIER[previousTier] || 1.0;
  const adjustedAmount = Math.floor(amount * multiplier);

  const newKarmaXP = Math.max(0, previousKarmaXP + adjustedAmount);
  const newTier = getTierFromXP(newKarmaXP);
  const tierChanged = newTier !== previousTier;

  // Create transaction record
  const transactionId = generateId();
  const insertTxStmt = db.prepare(`
    INSERT INTO karma_transactions (id, user_id, amount, reason, metadata)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertTxStmt.run(
    transactionId,
    userId,
    adjustedAmount,
    reason,
    metadata ? stringifyJsonField(metadata) : null
  );

  // Update user karma and tier
  const updateUserStmt = db.prepare(`
    UPDATE users
    SET karma_xp = ?, tier = ?
    WHERE id = ?
  `);
  updateUserStmt.run(newKarmaXP, newTier, userId);

  return {
    success: true,
    newKarmaXP,
    previousKarmaXP,
    change: adjustedAmount,
    newTier,
    previousTier,
    tierChanged,
    transactionId,
    xpToNextTier: getXPForNextTier(newKarmaXP),
  };
}

/**
 * Remove karma XP from a user (for penalties)
 */
export function removeKarma(
  userId: string,
  amount: number,
  reason: KarmaReason,
  metadata?: Record<string, unknown>
): KarmaOperationResult {
  const db = getDatabase();

  // Get current user data
  const userStmt = db.prepare('SELECT * FROM users WHERE id = ?');
  const user = userStmt.get(userId) as DbUser | undefined;

  if (!user) {
    throw new Error(`User not found: ${userId}`);
  }

  const previousKarmaXP = user.karma_xp;
  const previousTier = user.tier as UserTier;

  // Penalties are not multiplied - they're flat
  const change = -Math.abs(amount);
  const newKarmaXP = Math.max(0, previousKarmaXP + change);
  const newTier = getTierFromXP(newKarmaXP);
  const tierChanged = newTier !== previousTier;

  // Create transaction record
  const transactionId = generateId();
  const insertTxStmt = db.prepare(`
    INSERT INTO karma_transactions (id, user_id, amount, reason, metadata)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertTxStmt.run(
    transactionId,
    userId,
    change,
    reason,
    metadata ? stringifyJsonField(metadata) : null
  );

  // Update user karma and tier
  const updateUserStmt = db.prepare(`
    UPDATE users
    SET karma_xp = ?, tier = ?
    WHERE id = ?
  `);
  updateUserStmt.run(newKarmaXP, newTier, userId);

  return {
    success: true,
    newKarmaXP,
    previousKarmaXP,
    change,
    newTier,
    previousTier,
    tierChanged,
    transactionId,
    xpToNextTier: getXPForNextTier(newKarmaXP),
  };
}

/**
 * Get tier from karma XP value
 */
export function getTier(karmaXP: number): UserTier {
  return getTierFromXP(karmaXP);
}

/**
 * Check if user should tier up and apply the change
 * Returns the new tier if changed, null otherwise
 */
export function checkTierUp(userId: string): UserTier | null {
  const db = getDatabase();

  const userStmt = db.prepare('SELECT karma_xp, tier FROM users WHERE id = ?');
  const user = userStmt.get(userId) as Pick<DbUser, 'karma_xp' | 'tier'> | undefined;

  if (!user) {
    return null;
  }

  const correctTier = getTierFromXP(user.karma_xp);

  if (correctTier !== user.tier) {
    const updateStmt = db.prepare('UPDATE users SET tier = ? WHERE id = ?');
    updateStmt.run(correctTier, userId);
    return correctTier;
  }

  return null;
}

/**
 * Get detailed tier information for a user
 */
export function getTierInfo(userId: string): TierInfo | null {
  const db = getDatabase();

  const userStmt = db.prepare('SELECT karma_xp, tier FROM users WHERE id = ?');
  const user = userStmt.get(userId) as Pick<DbUser, 'karma_xp' | 'tier'> | undefined;

  if (!user) {
    return null;
  }

  const currentTier = user.tier as UserTier;
  const karmaXP = user.karma_xp;
  const xpToNextTier = getXPForNextTier(karmaXP);

  // Find next tier
  const tierOrder: UserTier[] = ['newbie', 'social', 'connector', 'host', 'icon', 'legend'];
  const currentIndex = tierOrder.indexOf(currentTier);
  const nextTier = currentIndex < tierOrder.length - 1 ? tierOrder[currentIndex + 1] : null;

  // Collect all unlocks up to current tier
  const allUnlocks: string[] = [];
  for (let i = 0; i <= currentIndex; i++) {
    allUnlocks.push(...TIER_UNLOCKS[tierOrder[i]]);
  }

  // Calculate progress percentage to next tier
  let tierProgress = 100;
  if (nextTier) {
    const currentThreshold = TIER_THRESHOLDS.find(t => t.tier === currentTier);
    const nextThreshold = TIER_THRESHOLDS.find(t => t.tier === nextTier);
    if (currentThreshold && nextThreshold) {
      const tierRange = nextThreshold.minXP - currentThreshold.minXP;
      const userProgress = karmaXP - currentThreshold.minXP;
      tierProgress = Math.min(100, Math.floor((userProgress / tierRange) * 100));
    }
  }

  return {
    currentTier,
    karmaXP,
    xpToNextTier,
    nextTier,
    currentTierUnlocks: TIER_UNLOCKS[currentTier] || [],
    allUnlocks,
    xpMultiplier: XP_MULTIPLIER[currentTier] || 1.0,
    tierProgress,
  };
}

/**
 * Get karma transactions for a user
 */
export function getKarmaTransactions(
  userId: string,
  options: { limit?: number; offset?: number; reason?: KarmaReason } = {}
): {
  transactions: Array<{
    id: string;
    amount: number;
    reason: KarmaReason;
    metadata: Record<string, unknown> | null;
    createdAt: Date;
  }>;
  total: number;
} {
  const db = getDatabase();
  const { limit = 50, offset = 0, reason } = options;

  // Build query with optional reason filter
  let whereClause = 'WHERE user_id = ?';
  const params: (string | number)[] = [userId];

  if (reason) {
    whereClause += ' AND reason = ?';
    params.push(reason);
  }

  // Get total count
  const countStmt = db.prepare(`SELECT COUNT(*) as count FROM karma_transactions ${whereClause}`);
  const countResult = countStmt.get(...params) as { count: number };

  // Get transactions
  const txStmt = db.prepare(`
    SELECT * FROM karma_transactions
    ${whereClause}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `);
  const transactions = txStmt.all(...params, limit, offset) as DbKarmaTransaction[];

  return {
    transactions: transactions.map(tx => ({
      id: tx.id,
      amount: tx.amount,
      reason: tx.reason as KarmaReason,
      metadata: parseJsonField<Record<string, unknown> | null>(tx.metadata, null),
      createdAt: new Date(tx.created_at),
    })),
    total: countResult.count,
  };
}

/**
 * Apply karma based on predefined reason (uses KARMA_REWARDS/KARMA_PENALTIES)
 */
export function applyKarma(
  userId: string,
  reason: KarmaReason,
  metadata?: Record<string, unknown>
): KarmaOperationResult {
  const rewardAmount = KARMA_REWARDS[reason];
  const penaltyAmount = KARMA_PENALTIES[reason];

  if (rewardAmount !== undefined && rewardAmount > 0) {
    return addKarma(userId, rewardAmount, reason, metadata);
  } else if (penaltyAmount !== undefined) {
    // Penalties in KARMA_PENALTIES are already negative
    return removeKarma(userId, Math.abs(penaltyAmount), reason, metadata);
  }

  throw new Error(`Unknown karma reason: ${reason}`);
}

/**
 * Get karma summary statistics for a user
 */
export function getKarmaSummary(userId: string): {
  totalEarned: number;
  totalLost: number;
  netKarma: number;
  topReasons: Array<{ reason: string; count: number; totalAmount: number }>;
} | null {
  const db = getDatabase();

  // Verify user exists
  const userStmt = db.prepare('SELECT id FROM users WHERE id = ?');
  const user = userStmt.get(userId);
  if (!user) {
    return null;
  }

  // Get total earned (positive amounts)
  const earnedStmt = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total
    FROM karma_transactions
    WHERE user_id = ? AND amount > 0
  `);
  const earned = earnedStmt.get(userId) as { total: number };

  // Get total lost (negative amounts)
  const lostStmt = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total
    FROM karma_transactions
    WHERE user_id = ? AND amount < 0
  `);
  const lost = lostStmt.get(userId) as { total: number };

  // Get top reasons
  const reasonsStmt = db.prepare(`
    SELECT reason, COUNT(*) as count, SUM(amount) as total_amount
    FROM karma_transactions
    WHERE user_id = ?
    GROUP BY reason
    ORDER BY count DESC
    LIMIT 5
  `);
  const reasons = reasonsStmt.all(userId) as Array<{
    reason: string;
    count: number;
    total_amount: number;
  }>;

  return {
    totalEarned: earned.total,
    totalLost: Math.abs(lost.total),
    netKarma: earned.total + lost.total,
    topReasons: reasons.map(r => ({
      reason: r.reason,
      count: r.count,
      totalAmount: r.total_amount,
    })),
  };
}
