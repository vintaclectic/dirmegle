import { randomUUID } from 'crypto';
import type { MatchMode, UserProfile, Match, MatchParticipant, ParticipantVotes } from '@dirmegle/shared';
import type { Room, RoomParticipant, MediaState, SerializedRoom, SignalingServer } from '../types.js';
import { redis, REDIS_KEYS, publish } from './redis.js';

// In-memory room storage for this instance
const rooms = new Map<string, Room>();

// Create a new room
export function createRoom(mode: MatchMode, hostId: string, isPublic: boolean = false): Room {
  const room: Room = {
    id: randomUUID(),
    mode,
    participants: new Map(),
    status: 'waiting',
    hostId,
    isPublic,
    spectatorCount: 0,
    createdAt: new Date(),
  };

  rooms.set(room.id, room);
  saveRoomToRedis(room);

  return room;
}

// Get room by ID
export function getRoom(roomId: string): Room | undefined {
  return rooms.get(roomId);
}

// Add participant to room
export async function addParticipant(
  roomId: string,
  userId: string,
  socketId: string,
  profile: UserProfile,
  isHost: boolean = false
): Promise<RoomParticipant | null> {
  const room = rooms.get(roomId);
  if (!room) return null;

  const participant: RoomParticipant = {
    odificuserId: userId,
    socketId,
    profile,
    isHost,
    joinedAt: new Date(),
    mediaState: { video: true, audio: true },
    isReady: false,
  };

  room.participants.set(userId, participant);

  // Store user-match mapping in Redis
  await redis.set(`${REDIS_KEYS.USER_MATCH}${userId}`, roomId);
  await saveRoomToRedis(room);

  return participant;
}

// Remove participant from room
export async function removeParticipant(
  roomId: string,
  userId: string
): Promise<{ room: Room | null; wasHost: boolean; remaining: number }> {
  const room = rooms.get(roomId);
  if (!room) return { room: null, wasHost: false, remaining: 0 };

  const participant = room.participants.get(userId);
  const wasHost = participant?.isHost ?? false;

  room.participants.delete(userId);
  await redis.del(`${REDIS_KEYS.USER_MATCH}${userId}`);

  const remaining = room.participants.size;

  // If room is empty, clean it up
  if (remaining === 0) {
    room.status = 'ended';
    rooms.delete(roomId);
    await redis.del(`${REDIS_KEYS.ROOM_STATE}${roomId}`);
    return { room: null, wasHost, remaining: 0 };
  }

  // If host left, assign new host
  if (wasHost && remaining > 0) {
    const newHost = room.participants.values().next().value;
    if (newHost) {
      newHost.isHost = true;
      room.hostId = newHost.odificuserId;
    }
  }

  await saveRoomToRedis(room);

  return { room, wasHost, remaining };
}

// Get participant by user ID
export function getParticipant(roomId: string, odificuserId: string): RoomParticipant | undefined {
  const room = rooms.get(roomId);
  return room?.participants.get(odificuserId);
}

// Update participant media state
export async function updateMediaState(
  roomId: string,
  odificuserId: string,
  mediaState: Partial<MediaState>
): Promise<boolean> {
  const room = rooms.get(roomId);
  if (!room) return false;

  const participant = room.participants.get(odificuserId);
  if (!participant) return false;

  participant.mediaState = { ...participant.mediaState, ...mediaState };
  await saveRoomToRedis(room);

  return true;
}

// Set participant ready status
export async function setParticipantReady(
  roomId: string,
  odificuserId: string,
  isReady: boolean = true
): Promise<boolean> {
  const room = rooms.get(roomId);
  if (!room) return false;

  const participant = room.participants.get(odificuserId);
  if (!participant) return false;

  participant.isReady = isReady;
  await saveRoomToRedis(room);

  return true;
}

// Check if all participants are ready
export function areAllReady(roomId: string): boolean {
  const room = rooms.get(roomId);
  if (!room) return false;

  for (const participant of room.participants.values()) {
    if (!participant.isReady) return false;
  }

  return room.participants.size > 1;
}

// Start match (change status to active)
export async function startMatch(roomId: string): Promise<boolean> {
  const room = rooms.get(roomId);
  if (!room) return false;

  room.status = 'active';
  room.startedAt = new Date();
  await saveRoomToRedis(room);

  return true;
}

// End match
export async function endMatch(roomId: string): Promise<Room | null> {
  const room = rooms.get(roomId);
  if (!room) return null;

  room.status = 'ended';

  // Clear user-match mappings
  for (const participant of room.participants.values()) {
    await redis.del(`${REDIS_KEYS.USER_MATCH}${participant.odificuserId}`);
  }

  // Clean up room
  rooms.delete(roomId);
  await redis.del(`${REDIS_KEYS.ROOM_STATE}${roomId}`);

  return room;
}

// Get all participants in room
export function getParticipants(roomId: string): RoomParticipant[] {
  const room = rooms.get(roomId);
  if (!room) return [];
  return Array.from(room.participants.values());
}

// Get other participants (excluding specified user)
export function getOtherParticipants(roomId: string, excludeUserId: string): RoomParticipant[] {
  const room = rooms.get(roomId);
  if (!room) return [];

  return Array.from(room.participants.values()).filter(
    (p) => p.odificuserId !== excludeUserId
  );
}

// Broadcast to all participants in room
export function broadcastToRoom<T>(
  io: SignalingServer,
  roomId: string,
  event: string,
  data: T,
  excludeUserId?: string
): void {
  const room = rooms.get(roomId);
  if (!room) return;

  for (const participant of room.participants.values()) {
    if (excludeUserId && participant.odificuserId === excludeUserId) continue;

    io.to(participant.socketId).emit(event as any, data as any);
  }
}

// Send to specific participant
export function sendToParticipant<T>(
  io: SignalingServer,
  roomId: string,
  userId: string,
  event: string,
  data: T
): void {
  const room = rooms.get(roomId);
  if (!room) return;

  const participant = room.participants.get(userId);
  if (!participant) return;

  io.to(participant.socketId).emit(event as any, data as any);
}

// Convert room to Match type for client
export function roomToMatch(room: Room): Match {
  const participants: MatchParticipant[] = Array.from(room.participants.values()).map((p) => ({
    id: randomUUID(),
    odificuserId: p.odificuserId,
    profile: p.profile,
    isHost: p.isHost,
    isMuted: !p.mediaState.audio,
    isVideoOff: !p.mediaState.video,
    joinedAt: p.joinedAt,
    xpEarned: 0,
    votesReceived: {
      positive: 0,
      negative: 0,
      funny: 0,
      interesting: 0,
    },
  }));

  return {
    id: room.id,
    mode: room.mode,
    status: room.status,
    participants,
    isPublic: room.isPublic,
    spectatorCount: room.spectatorCount,
    startedAt: room.startedAt,
    createdAt: room.createdAt,
  };
}

// Serialize room for Redis storage
function serializeRoom(room: Room): SerializedRoom {
  const participants = Array.from(room.participants.values()).map((p) => ({
    odificuserId: p.odificuserId,
    socketId: p.socketId,
    profile: p.profile,
    isHost: p.isHost,
    joinedAt: p.joinedAt.toISOString(),
    mediaState: p.mediaState,
    isReady: p.isReady,
  }));

  return {
    id: room.id,
    mode: room.mode,
    participants,
    status: room.status,
    hostId: room.hostId,
    currentGame: room.currentGame
      ? {
          ...room.currentGame,
          startedAt: room.currentGame.startedAt.toISOString(),
        }
      : undefined,
    isPublic: room.isPublic,
    spectatorCount: room.spectatorCount,
    createdAt: room.createdAt.toISOString(),
    startedAt: room.startedAt?.toISOString(),
  };
}

// Deserialize room from Redis
function deserializeRoom(data: SerializedRoom): Room {
  const participants = new Map<string, RoomParticipant>();

  for (const p of data.participants) {
    participants.set(p.odificuserId, {
      odificuserId: p.odificuserId,
      socketId: p.socketId,
      profile: p.profile,
      isHost: p.isHost,
      joinedAt: new Date(p.joinedAt),
      mediaState: p.mediaState,
      isReady: p.isReady,
    });
  }

  return {
    id: data.id,
    mode: data.mode,
    participants,
    status: data.status,
    hostId: data.hostId,
    currentGame: data.currentGame
      ? {
          ...data.currentGame,
          startedAt: new Date(data.currentGame.startedAt),
        }
      : undefined,
    isPublic: data.isPublic,
    spectatorCount: data.spectatorCount,
    createdAt: new Date(data.createdAt),
    startedAt: data.startedAt ? new Date(data.startedAt) : undefined,
  };
}

// Save room to Redis for multi-instance support
async function saveRoomToRedis(room: Room): Promise<void> {
  const serialized = serializeRoom(room);
  await redis.set(
    `${REDIS_KEYS.ROOM_STATE}${room.id}`,
    JSON.stringify(serialized),
    'EX',
    3600 // 1 hour TTL
  );
}

// Load room from Redis
export async function loadRoomFromRedis(roomId: string): Promise<Room | null> {
  const data = await redis.get(`${REDIS_KEYS.ROOM_STATE}${roomId}`);
  if (!data) return null;

  try {
    const serialized = JSON.parse(data) as SerializedRoom;
    const room = deserializeRoom(serialized);
    rooms.set(room.id, room);
    return room;
  } catch {
    return null;
  }
}

// Get room, loading from Redis if needed
export async function getRoomOrLoad(roomId: string): Promise<Room | null> {
  const room = rooms.get(roomId);
  if (room) return room;

  return loadRoomFromRedis(roomId);
}

// Set game state
export async function setGameState(
  roomId: string,
  gameType: string,
  state: Record<string, unknown>
): Promise<boolean> {
  const room = rooms.get(roomId);
  if (!room) return false;

  room.currentGame = {
    type: gameType,
    state,
    startedAt: room.currentGame?.startedAt ?? new Date(),
  };

  await saveRoomToRedis(room);
  return true;
}

// Clear game state
export async function clearGameState(roomId: string): Promise<boolean> {
  const room = rooms.get(roomId);
  if (!room) return false;

  room.currentGame = undefined;
  await saveRoomToRedis(room);
  return true;
}

// Get active rooms count
export function getActiveRoomsCount(): number {
  return rooms.size;
}

// Clean up stale rooms (for maintenance)
export async function cleanupStaleRooms(maxAgeMs: number = 3600000): Promise<number> {
  const now = Date.now();
  let cleaned = 0;

  for (const [roomId, room] of rooms.entries()) {
    const age = now - room.createdAt.getTime();
    if (age > maxAgeMs && room.participants.size === 0) {
      rooms.delete(roomId);
      await redis.del(`${REDIS_KEYS.ROOM_STATE}${roomId}`);
      cleaned++;
    }
  }

  return cleaned;
}
