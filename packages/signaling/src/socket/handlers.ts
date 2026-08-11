import { randomUUID } from 'crypto';
import type { UserProfile, UserTier } from '@dirmegle/shared';
import type { SignalingSocket, SignalingServer, AuthenticatedUser, MatchResult } from '../types.js';
import { getTierScore } from '../types.js';
import { setUserSocket, removeUserSocket, getUserMatch } from '../services/redis.js';
import {
  getRoom,
  getRoomOrLoad,
  removeParticipant,
  broadcastToRoom,
  roomToMatch,
} from '../services/rooms.js';
import { reportMatchEnded } from '../services/matchReporter.js';
import { leaveAllQueues } from '../services/matchmaking.js';
import { registerSocketEvents } from './events.js';

// Instance ID for multi-instance support
const INSTANCE_ID = process.env.INSTANCE_ID || randomUUID();

// Active sockets by user ID
const userSockets = new Map<string, SignalingSocket>();

// Get socket by user ID
export function getSocketByUserId(userId: string): SignalingSocket | undefined {
  return userSockets.get(userId);
}

// Authenticate socket connection
async function authenticateSocket(
  socket: SignalingSocket,
  token: string
): Promise<AuthenticatedUser | null> {
  try {
    // In production, validate JWT token with API server
    // For now, decode the token payload directly
    // Token format: base64({ userId, username, tier, ... })

    if (!token) {
      console.error('No token provided');
      return null;
    }

    // TODO: Replace with actual JWT verification via API
    // This is a placeholder that expects a base64-encoded JSON payload
    let payload: any;

    try {
      // Try to decode as base64 JSON (for development)
      const decoded = Buffer.from(token, 'base64').toString('utf-8');
      payload = JSON.parse(decoded);
    } catch {
      // If that fails, try parsing as JWT (extract payload)
      const parts = token.split('.');
      if (parts.length === 3 && parts[1]) {
        const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const decoded = Buffer.from(payloadBase64, 'base64').toString('utf-8');
        payload = JSON.parse(decoded);
      } else {
        console.error('Invalid token format');
        return null;
      }
    }

    if (!payload.userId || !payload.username) {
      console.error('Invalid token payload');
      return null;
    }

    const profile: UserProfile = {
      id: payload.userId,
      username: payload.username,
      avatarUrl: payload.avatarUrl,
      tier: payload.tier || 'newbie',
      karmaXP: payload.karmaXP || 0,
      vibesTags: payload.vibesTags || [],
      cosmetics: payload.cosmetics || { badgeIds: [] },
      stats: payload.stats || { totalMatches: 0, positiveVotes: 0, gamesWon: 0 },
    };

    return {
      userId: payload.userId,
      username: payload.username,
      tier: payload.tier || 'newbie',
      profile,
      sessionId: payload.sessionId || randomUUID(),
      ipAddress: socket.handshake.address,
    };
  } catch (error) {
    console.error('Authentication error:', error);
    return null;
  }
}

// Handle socket connection
export function handleConnection(io: SignalingServer): (socket: SignalingSocket) => void {
  return async (socket: SignalingSocket) => {
    const token = socket.handshake.auth['token'] as string;

    // Authenticate user
    const user = await authenticateSocket(socket, token);

    if (!user) {
      socket.emit('connection:error', {
        code: 'AUTH_FAILED',
        message: 'Authentication failed',
      });
      socket.disconnect(true);
      return;
    }

    // Check for existing connection
    const existingSocket = userSockets.get(user.userId);
    if (existingSocket) {
      // Disconnect old socket
      existingSocket.emit('connection:error', {
        code: 'DUPLICATE_CONNECTION',
        message: 'Connected from another location',
      });
      existingSocket.disconnect(true);
    }

    // Set socket data
    socket.data.userId = user.userId;
    socket.data.username = user.username;
    socket.data.tier = user.tier;
    socket.data.sessionId = user.sessionId;
    socket.data.ipAddress = user.ipAddress;

    // Track socket
    userSockets.set(user.userId, socket);

    // Store in Redis for multi-instance support
    await setUserSocket(user.userId, socket.id, INSTANCE_ID);

    // Check if user has an active match - verify room exists and user is participant
    const matchId = await getUserMatch(user.userId);
    console.log(`[DEBUG] On connect - ${user.username} getUserMatch result: ${matchId}`);

    if (matchId) {
      const room = await getRoomOrLoad(matchId);
      console.log(`[DEBUG] Room for ${matchId}: exists=${!!room}, hasUser=${room?.participants.has(user.userId)}`);

      if (room && room.participants.has(user.userId)) {
        socket.data.currentMatchId = matchId;
        console.log(`User ${user.username} reconnected to match ${matchId}`);
        // Re-emit match:joined so the frontend can restore match state after a brief disconnect
        const match = roomToMatch(room);
        socket.emit('match:joined', match);
      } else {
        // Stale match data - clear it
        console.log(`Clearing stale match data for user ${user.username}: ${matchId}`);
        // Clear from Redis
        const { removeUserMatch } = await import('../services/redis.js');
        await removeUserMatch(user.userId);
      }
    }

    // Also clear any stale queue entries
    console.log(`[DEBUG] Clearing stale queues for ${user.username}`);
    await leaveAllQueues(user.userId);
    console.log(`[DEBUG] Done clearing queues for ${user.username}`);

    // Emit connection established
    socket.emit('connection:established', {
      userId: user.userId,
      sessionId: user.sessionId,
    });

    console.log(`User connected: ${user.username} (${user.userId}) - Socket: ${socket.id}`);

    // Register event handlers
    registerSocketEvents(io, socket, user);

    // Handle disconnect
    socket.on('disconnect', async (reason) => {
      console.log(`User disconnected: ${user.username} (${user.userId}) - Reason: ${reason}`);

      // Grace period: wait 3s before cleanup to allow brief reconnects (page nav, transport switch).
      // If the user reconnects within 3s the new socket will have replaced this one in userSockets,
      // so the currentSocket.id !== socket.id check below will bail out cleanly.
      await new Promise(resolve => setTimeout(resolve, 3000));

      // Check if this socket is still the active socket for this user.
      // If the user has already reconnected with a new socket, skip cleanup
      // to avoid wiping out state that belongs to the new session.
      const currentSocket = userSockets.get(user.userId);
      if (currentSocket && currentSocket.id !== socket.id) {
        console.log(`User ${user.username} already reconnected with new socket ${currentSocket.id}, skipping cleanup for old socket ${socket.id}`);
        return;
      }

      // Clean up socket tracking
      userSockets.delete(user.userId);
      await removeUserSocket(user.userId);

      // Leave any queues
      await leaveAllQueues(user.userId);

      // Handle room cleanup
      if (socket.data.currentMatchId) {
        /*
         * Snapshot the roster BEFORE removing anyone. removeParticipant deletes
         * the leaving user from the map and returns room:null once the room is
         * empty, so reading participants afterwards would report an incomplete
         * (or empty) list — and referral qualification counts matches per
         * participant, so a wrong roster here silently breaks invite payouts.
         */
        const departingRoom = await getRoomOrLoad(socket.data.currentMatchId);
        const rosterBefore = departingRoom
          ? Array.from(departingRoom.participants.values()).map((p) => p.odificuserId)
          : [];
        const roomMode = departingRoom?.mode ?? 'unknown';
        const roomStartedAt = departingRoom?.startedAt ?? null;

        const result = await removeParticipant(socket.data.currentMatchId, user.userId);

        /*
         * The match is over when fewer than two people remain — including the
         * case where the room emptied entirely and removeParticipant returned
         * room:null. Both paths must persist, or matches that end by "everyone
         * left at once" would never be recorded.
         */
        if (result.remaining < 2 && rosterBefore.length >= 2) {
          reportMatchEnded({
            matchId: socket.data.currentMatchId,
            mode: roomMode,
            participants: rosterBefore,
            startedAt: roomStartedAt,
          });
        }

        if (result.room) {
          // Notify other participants
          broadcastToRoom(io, result.room.id, 'match:participant_left', {
            odificuserId: user.userId,
            reason: 'disconnected',
          });

          // If room is now too small, end the match
          if (result.remaining < 2) {
            broadcastToRoom(io, result.room.id, 'match:ended', {
              matchId: result.room.id,
              duration: result.room.startedAt
                ? Date.now() - result.room.startedAt.getTime()
                : 0,
              xpEarned: 0,
              xpBreakdown: {
                timeBonus: 0,
                voteBonus: 0,
                gameBonus: 0,
                streakBonus: 0,
                firstMatchBonus: 0,
              },
              votesReceived: {
                positive: 0,
                negative: 0,
                funny: 0,
                interesting: 0,
              },
              gamesPlayed: 0,
            });
          }
        }
      }
    });
  };
}

// Handle match found - create room and notify users
export async function handleMatchFound(
  io: SignalingServer,
  result: MatchResult
): Promise<void> {
  const { matchId, participants, mode } = result;

  // Determine host (first user in the list)
  const hostEntry = participants[0];
  if (!hostEntry) return;

  // Create room
  const { createRoom, addParticipant, roomToMatch, getRoom } = await import('../services/rooms.js');
  const room = createRoom(mode, hostEntry.odificuserId, false);

  // Add all participants to room
  for (let i = 0; i < participants.length; i++) {
    const participant = participants[i];
    if (!participant) continue;

    const socket = userSockets.get(participant.odificuserId);
    if (!socket) {
      console.warn(`Socket not found for matched user: ${participant.odificuserId}`);
      continue;
    }

    // Create a minimal profile from queue entry
    const profile: UserProfile = {
      id: participant.odificuserId,
      username: socket.data.username,
      tier: socket.data.tier as UserTier,
      karmaXP: 0,
      vibesTags: participant.preferredVibes,
      cosmetics: { badgeIds: [] },
      stats: { totalMatches: 0, positiveVotes: 0, gamesWon: 0 },
    };

    await addParticipant(
      room.id,
      participant.odificuserId,
      participant.socketId,
      profile,
      i === 0 // First user is host
    );

    socket.data.currentMatchId = room.id;
  }

  // Notify all participants
  const match = roomToMatch(room);

  for (const participant of participants) {
    const socket = userSockets.get(participant.odificuserId);
    if (socket) {
      socket.emit('matchmaking:found', {
        success: true,
        matchId: room.id,
      });

      socket.emit('match:joined', match);
    }
  }

  console.log(`Match created: ${room.id} with ${participants.length} participants`);
}

// Get all connected user IDs
export function getConnectedUsers(): string[] {
  return Array.from(userSockets.keys());
}

// Get connected user count
export function getConnectedUserCount(): number {
  return userSockets.size;
}

// Broadcast to specific user
export function emitToUser(
  userId: string,
  event: string,
  data: unknown
): boolean {
  const socket = userSockets.get(userId);
  if (socket) {
    (socket.emit as any)(event, data);
    return true;
  }
  return false;
}
