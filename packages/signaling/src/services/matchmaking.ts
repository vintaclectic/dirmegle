import { randomUUID } from 'crypto';
import type { MatchMode, UserProfile } from '@dirmegle/shared';
import { CONFIG } from '@dirmegle/shared';
import type { QueueEntry, MatchResult, SignalingServer } from '../types.js';
import { getTierScore } from '../types.js';
import {
  redis,
  REDIS_KEYS,
  addToQueue,
  removeFromQueue,
  getQueueMembers,
  getQueueSize,
  getUserState,
  publish,
  subscribe,
} from './redis.js';
import { createRoom, addParticipant, roomToMatch, getRoom } from './rooms.js';

// Match size requirements from config
const MATCH_SIZES = CONFIG.MATCH_SIZES;

// Tier score difference threshold for quality matching
const TIER_MATCH_THRESHOLD = 200;

// Interest match bonus (higher score = better match)
const INTEREST_MATCH_WEIGHT = 50;

// Get queue key for mode
function getQueueKey(mode: MatchMode): string {
  return `${REDIS_KEYS.QUEUE_PREFIX}${mode}`;
}

// Add user to matchmaking queue
export async function joinQueue(entry: QueueEntry): Promise<{ position: number; estimatedWait: number }> {
  const queueKey = getQueueKey(entry.mode);

  // Calculate priority score (lower = higher priority)
  // Use timestamp so earlier entries are matched first
  const score = entry.queuedAt;

  await addToQueue(queueKey, entry.odificuserId, score, {
    odificuserId: entry.odificuserId,
    socketId: entry.socketId,
    mode: entry.mode,
    tier: entry.tier,
    tierScore: entry.tierScore.toString(),
    interests: JSON.stringify(entry.interests),
    preferredVibes: JSON.stringify(entry.preferredVibes),
    partyUserIds: entry.partyUserIds ? JSON.stringify(entry.partyUserIds) : '',
    topicId: entry.topicId || '',
    regionPreference: entry.regionPreference || '',
    sex: entry.sex || '',
    countryCode: entry.countryCode || '',
    preferCountry: entry.preferCountry || 'worldwide',
    preferSex: entry.preferSex || 'both',
    blocked: JSON.stringify(entry.blocked || []),
  });

  // Get queue position
  const position = await getQueueSize(queueKey);

  // Estimate wait time based on queue size and average match time
  const estimatedWait = Math.max(5, position * 3); // 3 seconds per position, min 5 seconds

  return { position, estimatedWait };
}

// Remove user from matchmaking queue
export async function leaveQueue(userId: string, mode: MatchMode): Promise<void> {
  const queueKey = getQueueKey(mode);
  await removeFromQueue(queueKey, userId);
}

// Remove user from all queues
export async function leaveAllQueues(userId: string): Promise<void> {
  const modes: MatchMode[] = ['solo', 'duo', 'trio', 'party', 'arena', 'topic'];

  await Promise.all(modes.map((mode) => leaveQueue(userId, mode)));
}

// Parse queue entry from Redis data
function parseQueueEntry(userId: string, data: Record<string, string>): QueueEntry | null {
  if (!data['socketId'] || !data['mode']) return null;

  return {
    odificuserId: userId,
    socketId: data['socketId'],
    mode: data['mode'] as MatchMode,
    tier: (data['tier'] || 'newbie') as any,
    tierScore: parseInt(data['tierScore'] || '0', 10),
    interests: data['interests'] ? JSON.parse(data['interests']) : [],
    preferredVibes: data['preferredVibes'] ? JSON.parse(data['preferredVibes']) : [],
    partyUserIds: data['partyUserIds'] ? JSON.parse(data['partyUserIds']) : undefined,
    topicId: data['topicId'] || undefined,
    regionPreference: data['regionPreference'] || undefined,
    sex: data['sex'] || undefined,
    countryCode: data['countryCode'] || undefined,
    preferCountry: data['preferCountry'] || 'worldwide',
    preferSex: data['preferSex'] || 'both',
    blocked: data['blocked'] ? JSON.parse(data['blocked']) : [],
    queuedAt: parseInt(data['queuedAt'] || Date.now().toString(), 10),
  };
}

export function isBlocked(a: QueueEntry, b: QueueEntry): boolean {
  return !!a.blocked?.includes(b.odificuserId) || !!b.blocked?.includes(a.odificuserId);
}

/** Group rooms: keep queue order, drop anyone blocked by/with someone ahead of them. */
export function withoutBlockedPairs(entries: QueueEntry[]): QueueEntry[] {
  const kept: QueueEntry[] = [];
  for (const entry of entries) if (!kept.some((k) => isBlocked(k, entry))) kept.push(entry);
  return kept;
}

// Calculate match quality score between two users — revolutionary algorithmic matching
export function calculateMatchScore(entry1: QueueEntry, entry2: QueueEntry): number {
  if (isBlocked(entry1, entry2)) return -9999;

  let score = 100; // Base score

  // ── HARD FILTERS (disqualify if violated) ──────────────────────────────
  // Country exclusivity — if either user wants a specific country, the other must match
  const e1WantsCountry = entry1.preferCountry && entry1.preferCountry !== 'worldwide';
  const e2WantsCountry = entry2.preferCountry && entry2.preferCountry !== 'worldwide';

  if (e1WantsCountry && entry2.countryCode !== entry1.preferCountry) return -9999;
  if (e2WantsCountry && entry1.countryCode !== entry2.preferCountry) return -9999;

  // Gender preference hard filter
  const e1WantsSex = entry1.preferSex && entry1.preferSex !== 'both';
  const e2WantsSex = entry2.preferSex && entry2.preferSex !== 'both';

  if (e1WantsSex && entry2.sex !== entry1.preferSex) return -9999;
  if (e2WantsSex && entry1.sex !== entry2.preferSex) return -9999;

  // ── SOFT SCORE BONUSES (higher = better) ──────────────────────────────
  // Same country bonus — people from same country get strong bonus
  if (entry1.countryCode && entry2.countryCode && entry1.countryCode === entry2.countryCode) {
    score += 80;
  }

  // Tier difference penalty (closer tiers = better match)
  const tierDiff = Math.abs(entry1.tierScore - entry2.tierScore);
  if (tierDiff > TIER_MATCH_THRESHOLD) {
    score -= Math.min(50, tierDiff / 10);
  }

  // Interest overlap bonus
  const commonInterests = entry1.interests.filter((i) => entry2.interests.includes(i));
  score += commonInterests.length * INTEREST_MATCH_WEIGHT;

  // Vibe overlap bonus
  const commonVibes = entry1.preferredVibes.filter((v) => entry2.preferredVibes.includes(v));
  score += commonVibes.length * 20;

  // Topic match bonus
  if (entry1.topicId && entry1.topicId === entry2.topicId) {
    score += 100;
  }

  // Region/country preference soft bonus (both prefer worldwide = universal compatibility)
  if (
    (!entry1.preferCountry || entry1.preferCountry === 'worldwide') &&
    (!entry2.preferCountry || entry2.preferCountry === 'worldwide')
  ) {
    score += 10;
  }

  return score;
}

// Find best match for solo mode
async function findSoloMatch(queueKey: string): Promise<QueueEntry[] | null> {
  const userIds = await getQueueMembers(queueKey, 20);
  if (userIds.length < 2) return null;

  const entries: QueueEntry[] = [];

  // Load user data
  for (const odificuserId of userIds) {
    const state = await getUserState(odificuserId);
    if (state) {
      const entry = parseQueueEntry(odificuserId, state);
      if (entry) entries.push(entry);
    }
  }

  if (entries.length < 2) return null;

  // Find best pair
  let bestPair: [QueueEntry, QueueEntry] | null = null;
  let bestScore = -1;

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const entry1 = entries[i];
      const entry2 = entries[j];
      if (!entry1 || !entry2) continue;

      const score = calculateMatchScore(entry1, entry2);

      // Accept first match above threshold for speed
      if (score > 80) {
        return [entry1, entry2];
      }

      if (score > bestScore) {
        bestScore = score;
        bestPair = [entry1, entry2];
      }
    }
  }

  // Return best pair if acceptable
  if (bestPair && bestScore > 50) {
    return bestPair;
  }

  // If queue has been waiting, match anyway (but still respect hard filters)
  const oldestEntry = entries[0];
  if (oldestEntry && Date.now() - oldestEntry.queuedAt > 30000 && entries[1]) {
    // Find first pair that passes hard filters even after timeout
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const e1 = entries[i]!;
        const e2 = entries[j]!;
        if (calculateMatchScore(e1, e2) > -9999) {
          return [e1, e2];
        }
      }
    }
  }

  return null;
}

// Find match for duo mode (2v2)
async function findDuoMatch(queueKey: string): Promise<QueueEntry[] | null> {
  const userIds = await getQueueMembers(queueKey, 40);
  if (userIds.length < 4) return null;

  const queued: QueueEntry[] = [];

  for (const odificuserId of userIds) {
    const state = await getUserState(odificuserId);
    if (state) {
      const entry = parseQueueEntry(odificuserId, state);
      if (entry) queued.push(entry);
    }
  }
  const entries = withoutBlockedPairs(queued);

  if (entries.length < 4) return null;

  // For duo, try to match groups or individuals
  // Simple approach: take first 4 compatible users
  const matched: QueueEntry[] = [];
  const targetTierScore = entries[0]?.tierScore ?? 0;

  for (const entry of entries) {
    if (matched.length >= 4) break;

    // Check tier compatibility with already matched
    const isCompatible = matched.every(
      (m) => Math.abs(m.tierScore - entry.tierScore) <= TIER_MATCH_THRESHOLD * 2
    );

    if (isCompatible) {
      matched.push(entry);
    }
  }

  if (matched.length >= 4) {
    return matched.slice(0, 4);
  }

  // Fallback: match anyone after waiting
  const oldestEntry = entries[0];
  if (oldestEntry && Date.now() - oldestEntry.queuedAt > 45000 && entries.length >= 4) {
    return entries.slice(0, 4);
  }

  return null;
}

// Find match for trio mode (3v3)
async function findTrioMatch(queueKey: string): Promise<QueueEntry[] | null> {
  const userIds = await getQueueMembers(queueKey, 60);
  if (userIds.length < 6) return null;

  const queued: QueueEntry[] = [];

  for (const odificuserId of userIds) {
    const state = await getUserState(odificuserId);
    if (state) {
      const entry = parseQueueEntry(odificuserId, state);
      if (entry) queued.push(entry);
    }
  }
  const entries = withoutBlockedPairs(queued);

  if (entries.length < 6) return null;

  // Simple matching for trio
  const matched: QueueEntry[] = [];

  for (const entry of entries) {
    if (matched.length >= 6) break;

    const isCompatible = matched.every(
      (m) => Math.abs(m.tierScore - entry.tierScore) <= TIER_MATCH_THRESHOLD * 3
    );

    if (isCompatible || matched.length === 0) {
      matched.push(entry);
    }
  }

  if (matched.length >= 6) {
    return matched.slice(0, 6);
  }

  const oldestEntry = entries[0];
  if (oldestEntry && Date.now() - oldestEntry.queuedAt > 60000 && entries.length >= 6) {
    return entries.slice(0, 6);
  }

  return null;
}

// Find match for party mode (group vs group)
async function findPartyMatch(queueKey: string): Promise<QueueEntry[] | null> {
  const userIds = await getQueueMembers(queueKey, 100);
  if (userIds.length < 8) return null;

  const queued: QueueEntry[] = [];

  for (const odificuserId of userIds) {
    const state = await getUserState(odificuserId);
    if (state) {
      const entry = parseQueueEntry(odificuserId, state);
      if (entry) queued.push(entry);
    }
  }
  const entries = withoutBlockedPairs(queued);

  // Group entries by party
  const parties = new Map<string, QueueEntry[]>();
  const solos: QueueEntry[] = [];

  for (const entry of entries) {
    if (entry.partyUserIds && entry.partyUserIds.length > 0) {
      const partyKey = [...entry.partyUserIds, entry.odificuserId].sort().join(',');
      if (!parties.has(partyKey)) {
        parties.set(partyKey, []);
      }
      parties.get(partyKey)!.push(entry);
    } else {
      solos.push(entry);
    }
  }

  // Try to match complete parties
  const partyGroups = Array.from(parties.values());
  if (partyGroups.length >= 2) {
    // Match two largest parties
    partyGroups.sort((a, b) => b.length - a.length);
    const party1 = partyGroups[0];
    const party2 = partyGroups[1];
    if (party1 && party2 && party1.length >= 2 && party2.length >= 2) {
      return [...party1, ...party2];
    }
  }

  // Fill with solos if needed
  if (entries.length >= 8) {
    return entries.slice(0, 8);
  }

  return null;
}

// Find match for arena mode (large group)
async function findArenaMatch(queueKey: string): Promise<QueueEntry[] | null> {
  const userIds = await getQueueMembers(queueKey, 50);
  // Arena can start with 2+ users
  if (userIds.length < 2) return null;

  const queued: QueueEntry[] = [];

  for (const odificuserId of userIds) {
    const state = await getUserState(odificuserId);
    if (state) {
      const entry = parseQueueEntry(odificuserId, state);
      if (entry) queued.push(entry);
    }
  }
  const entries = withoutBlockedPairs(queued);

  // Arena matches start when we have enough users or after timeout
  const minSize = Math.min(entries.length, 10);
  const oldestEntry = entries[0];

  if (entries.length >= 10 || (oldestEntry && Date.now() - oldestEntry.queuedAt > 30000 && entries.length >= 2)) {
    return entries.slice(0, Math.min(entries.length, 50));
  }

  return null;
}

// Find match for topic mode
async function findTopicMatch(queueKey: string): Promise<QueueEntry[] | null> {
  const userIds = await getQueueMembers(queueKey, 30);
  if (userIds.length < 2) return null;

  const queued: QueueEntry[] = [];

  for (const odificuserId of userIds) {
    const state = await getUserState(odificuserId);
    if (state) {
      const entry = parseQueueEntry(odificuserId, state);
      if (entry) queued.push(entry);
    }
  }
  const entries = withoutBlockedPairs(queued);

  if (entries.length < 2) return null;

  // Group by topic
  const byTopic = new Map<string, QueueEntry[]>();

  for (const entry of entries) {
    const topic = entry.topicId || 'general';
    if (!byTopic.has(topic)) {
      byTopic.set(topic, []);
    }
    byTopic.get(topic)!.push(entry);
  }

  // Find topics with enough users
  for (const [topic, topicEntries] of byTopic.entries()) {
    if (topicEntries.length >= 2) {
      return topicEntries.slice(0, Math.min(topicEntries.length, 8));
    }
  }

  // Fallback: match regardless of topic after waiting
  const oldestEntry = entries[0];
  if (oldestEntry && Date.now() - oldestEntry.queuedAt > 45000) {
    return entries.slice(0, 2);
  }

  return null;
}

// Process matchmaking for a mode
async function processQueue(mode: MatchMode): Promise<MatchResult | null> {
  const queueKey = getQueueKey(mode);

  let matched: QueueEntry[] | null = null;

  switch (mode) {
    case 'solo':
      matched = await findSoloMatch(queueKey);
      break;
    case 'duo':
      matched = await findDuoMatch(queueKey);
      break;
    case 'trio':
      matched = await findTrioMatch(queueKey);
      break;
    case 'party':
      matched = await findPartyMatch(queueKey);
      break;
    case 'arena':
      matched = await findArenaMatch(queueKey);
      break;
    case 'topic':
      matched = await findTopicMatch(queueKey);
      break;
  }

  if (!matched || matched.length < 2) return null;

  // Remove matched users from queue
  await Promise.all(matched.map((entry) => removeFromQueue(queueKey, entry.odificuserId)));

  // Create match result
  const matchId = randomUUID();

  return {
    matchId,
    participants: matched,
    mode,
  };
}

// Matchmaking loop - runs continuously
let matchmakingInterval: NodeJS.Timeout | null = null;

export function startMatchmaking(
  io: SignalingServer,
  onMatch: (result: MatchResult) => void
): void {
  if (matchmakingInterval) return;

  const modes: MatchMode[] = ['solo', 'duo', 'trio', 'party', 'arena', 'topic'];

  matchmakingInterval = setInterval(async () => {
    for (const mode of modes) {
      try {
        const result = await processQueue(mode);
        if (result) {
          console.log(`Match found for ${mode}:`, result.matchId, `(${result.participants.length} users)`);
          onMatch(result);
        }
      } catch (error) {
        console.error(`Matchmaking error for ${mode}:`, error);
      }
    }
  }, 1000); // Check every second

  console.log('Matchmaking service started');
}

export function stopMatchmaking(): void {
  if (matchmakingInterval) {
    clearInterval(matchmakingInterval);
    matchmakingInterval = null;
    console.log('Matchmaking service stopped');
  }
}

// Get queue stats
export async function getQueueStats(): Promise<Record<MatchMode, number>> {
  const modes: MatchMode[] = ['solo', 'duo', 'trio', 'party', 'arena', 'topic'];
  const stats: Partial<Record<MatchMode, number>> = {};

  for (const mode of modes) {
    stats[mode] = await getQueueSize(getQueueKey(mode));
  }

  return stats as Record<MatchMode, number>;
}

// Check if user is in any queue
export async function isUserInQueue(userId: string): Promise<MatchMode | null> {
  const state = await getUserState(userId);
  if (state?.['queueKey']) {
    const mode = state['queueKey'].replace(REDIS_KEYS.QUEUE_PREFIX, '') as MatchMode;
    return mode;
  }
  return null;
}
