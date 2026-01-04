import { randomUUID } from 'crypto';
import type { MatchmakingRequest, UserProfile } from '@dirmegle/shared';
import type {
  SignalingSocket,
  SignalingServer,
  AuthenticatedUser,
  QueueEntry,
  VoteType,
} from '../types.js';
import { getTierScore } from '../types.js';
import {
  joinQueue,
  leaveQueue,
  isUserInQueue,
} from '../services/matchmaking.js';
import {
  getRoom,
  getRoomOrLoad,
  addParticipant,
  removeParticipant,
  updateMediaState,
  setParticipantReady,
  areAllReady,
  startMatch,
  endMatch,
  getParticipants,
  getOtherParticipants,
  broadcastToRoom,
  sendToParticipant,
  roomToMatch,
  setGameState,
  clearGameState,
} from '../services/rooms.js';
import { getSocketByUserId } from './handlers.js';

// Register all socket event handlers
export function registerSocketEvents(
  io: SignalingServer,
  socket: SignalingSocket,
  user: AuthenticatedUser
): void {
  // ==========================================
  // MATCHMAKING EVENTS
  // ==========================================

  // Join matchmaking queue
  socket.on('matchmaking:join', async (request: MatchmakingRequest) => {
    try {
      // Check if already in queue
      const existingQueue = await isUserInQueue(user.userId);
      if (existingQueue) {
        socket.emit('matchmaking:error', {
          code: 'ALREADY_IN_QUEUE',
          message: 'You are already in a matchmaking queue',
        });
        return;
      }

      // Check if in active match
      if (socket.data.currentMatchId) {
        socket.emit('matchmaking:error', {
          code: 'IN_MATCH',
          message: 'You must leave your current match first',
        });
        return;
      }

      // Create queue entry
      const entry: QueueEntry = {
        odificuserId: user.userId,
        socketId: socket.id,
        mode: request.mode,
        tier: user.tier,
        tierScore: getTierScore(user.tier),
        interests: request.interests || [],
        preferredVibes: request.preferredVibes || [],
        partyUserIds: request.partyUserIds,
        topicId: request.topicId,
        regionPreference: request.regionPreference,
        queuedAt: Date.now(),
      };

      const { position, estimatedWait } = await joinQueue(entry);

      socket.emit('matchmaking:searching', {
        queuePosition: position,
        estimatedWait,
      });

      console.log(`User ${user.username} joined ${request.mode} queue at position ${position}`);
    } catch (error) {
      console.error('matchmaking:join error:', error);
      socket.emit('matchmaking:error', {
        code: 'QUEUE_ERROR',
        message: 'Failed to join matchmaking queue',
      });
    }
  });

  // Cancel matchmaking
  socket.on('matchmaking:cancel', async () => {
    try {
      const mode = await isUserInQueue(user.userId);
      if (mode) {
        await leaveQueue(user.userId, mode);
        socket.emit('matchmaking:cancelled');
        console.log(`User ${user.username} cancelled matchmaking`);
      }
    } catch (error) {
      console.error('matchmaking:cancel error:', error);
    }
  });

  // ==========================================
  // MATCH EVENTS
  // ==========================================

  // User ready to connect
  socket.on('match:ready', async () => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      const room = await getRoomOrLoad(matchId);
      if (!room) return;

      await setParticipantReady(matchId, user.userId, true);

      // Check if all participants are ready
      if (areAllReady(matchId)) {
        await startMatch(matchId);

        const match = roomToMatch(room);
        broadcastToRoom(io, matchId, 'match:started', match);

        console.log(`Match ${matchId} started`);
      }
    } catch (error) {
      console.error('match:ready error:', error);
    }
  });

  // Skip current match
  socket.on('match:skip', async () => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      // Remove from room
      const result = await removeParticipant(matchId, user.userId);
      socket.data.currentMatchId = undefined;

      if (result.room) {
        // Notify other participants
        broadcastToRoom(io, result.room.id, 'match:participant_left', {
          odificuserId: user.userId,
          reason: 'skipped',
        });
      }

      // Emit end summary to the skipping user
      socket.emit('match:ended', {
        matchId,
        duration: 0,
        xpEarned: 0, // No XP for skipping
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

      console.log(`User ${user.username} skipped match ${matchId}`);
    } catch (error) {
      console.error('match:skip error:', error);
    }
  });

  // Leave match
  socket.on('match:leave', async () => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      const room = await getRoomOrLoad(matchId);
      const startedAt = room?.startedAt;

      // Remove from room
      const result = await removeParticipant(matchId, user.userId);
      socket.data.currentMatchId = undefined;

      if (result.room) {
        broadcastToRoom(io, result.room.id, 'match:participant_left', {
          odificuserId: user.userId,
          reason: 'left',
        });
      }

      // Calculate duration and basic XP
      const duration = startedAt ? Date.now() - startedAt.getTime() : 0;
      const timeBonus = Math.floor(duration / 60000) * 10; // 10 XP per minute

      socket.emit('match:ended', {
        matchId,
        duration,
        xpEarned: timeBonus,
        xpBreakdown: {
          timeBonus,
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

      console.log(`User ${user.username} left match ${matchId}`);
    } catch (error) {
      console.error('match:leave error:', error);
    }
  });

  // Vote on participant
  socket.on('match:vote', async (vote) => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      const room = await getRoomOrLoad(matchId);
      if (!room) return;

      // Get target participant
      const targetParticipant = room.participants.get(vote.odificuserId);
      if (!targetParticipant) return;

      // Send anonymous vote notification to target
      sendToParticipant(io, matchId, vote.odificuserId, 'match:vote_received', {
        type: vote.type,
        from: 'anonymous',
      });

      console.log(`Vote ${vote.type} from ${user.userId} to ${vote.odificuserId}`);
    } catch (error) {
      console.error('match:vote error:', error);
    }
  });

  // ==========================================
  // WebRTC SIGNALING EVENTS (FAST PATH)
  // ==========================================

  // Relay WebRTC offer - MINIMAL LATENCY
  socket.on('rtc:offer', (data) => {
    const matchId = socket.data.currentMatchId;
    if (!matchId) return;

    const targetSocket = getSocketByUserId(data.odificuserToUserId);
    if (targetSocket) {
      // Direct emit for minimal latency
      targetSocket.emit('rtc:offer', {
        fromUserId: user.userId,
        offer: data.offer,
      });
    }
  });

  // Relay WebRTC answer - MINIMAL LATENCY
  socket.on('rtc:answer', (data) => {
    const matchId = socket.data.currentMatchId;
    if (!matchId) return;

    const targetSocket = getSocketByUserId(data.odificuserToUserId);
    if (targetSocket) {
      // Direct emit for minimal latency
      targetSocket.emit('rtc:answer', {
        fromUserId: user.userId,
        answer: data.answer,
      });
    }
  });

  // Relay ICE candidate - MINIMAL LATENCY
  socket.on('rtc:ice_candidate', (data) => {
    const matchId = socket.data.currentMatchId;
    if (!matchId) return;

    const targetSocket = getSocketByUserId(data.odificuserToUserId);
    if (targetSocket) {
      // Direct emit for minimal latency
      targetSocket.emit('rtc:ice_candidate', {
        fromUserId: user.userId,
        candidate: data.candidate,
      });
    }
  });

  // ==========================================
  // MEDIA EVENTS
  // ==========================================

  // Toggle video
  socket.on('media:toggle_video', async (enabled) => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      await updateMediaState(matchId, user.userId, { video: enabled });

      // Get current participant to get full media state
      const room = await getRoomOrLoad(matchId);
      const participant = room?.participants.get(user.userId);

      if (participant) {
        broadcastToRoom(
          io,
          matchId,
          'media:state_changed',
          {
            odificuserId: user.userId,
            video: enabled,
            audio: participant.mediaState.audio,
          },
          user.userId
        );
      }
    } catch (error) {
      console.error('media:toggle_video error:', error);
    }
  });

  // Toggle audio
  socket.on('media:toggle_audio', async (enabled) => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      await updateMediaState(matchId, user.userId, { audio: enabled });

      const room = await getRoomOrLoad(matchId);
      const participant = room?.participants.get(user.userId);

      if (participant) {
        broadcastToRoom(
          io,
          matchId,
          'media:state_changed',
          {
            odificuserId: user.userId,
            video: participant.mediaState.video,
            audio: enabled,
          },
          user.userId
        );
      }
    } catch (error) {
      console.error('media:toggle_audio error:', error);
    }
  });

  // ==========================================
  // CHAT EVENTS
  // ==========================================

  // Chat message
  socket.on('chat:message', async (message) => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      // Basic message validation
      if (!message.text || message.text.length > 500) return;

      broadcastToRoom(
        io,
        matchId,
        'chat:message',
        {
          fromUserId: user.userId,
          username: user.username,
          text: message.text,
          isEmoji: message.isEmoji,
          timestamp: new Date(),
        },
        user.userId
      );
    } catch (error) {
      console.error('chat:message error:', error);
    }
  });

  // Typing indicator
  socket.on('chat:typing', async (isTyping) => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      broadcastToRoom(
        io,
        matchId,
        'chat:typing',
        {
          odificuserId: user.userId,
          isTyping,
        },
        user.userId
      );
    } catch (error) {
      console.error('chat:typing error:', error);
    }
  });

  // ==========================================
  // GAME EVENTS
  // ==========================================

  // Start game
  socket.on('game:start', async (gameType) => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      const room = await getRoomOrLoad(matchId);
      if (!room) return;

      // Only host can start games
      const participant = room.participants.get(user.userId);
      if (!participant?.isHost) return;

      // Initialize game state based on type
      const initialState: Record<string, unknown> = {
        gameType,
        round: 1,
        maxRounds: 5,
        players: Array.from(room.participants.keys()),
      };

      await setGameState(matchId, gameType, initialState);

      broadcastToRoom(io, matchId, 'game:started', {
        gameType,
        state: initialState,
      });

      console.log(`Game ${gameType} started in match ${matchId}`);
    } catch (error) {
      console.error('game:start error:', error);
    }
  });

  // Game action
  socket.on('game:action', async (action) => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      const room = await getRoomOrLoad(matchId);
      if (!room?.currentGame) return;

      // Process action and update state
      const fullAction = {
        ...action,
        odificuserId: user.userId,
        timestamp: new Date(),
      };

      // Update game state based on action
      const updatedState = processGameAction(room.currentGame.state, fullAction);
      await setGameState(matchId, room.currentGame.type, updatedState);

      broadcastToRoom(io, matchId, 'game:state_updated', updatedState);
    } catch (error) {
      console.error('game:action error:', error);
    }
  });

  // End game
  socket.on('game:end', async () => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      const room = await getRoomOrLoad(matchId);
      if (!room?.currentGame) return;

      // Only host can end games
      const participant = room.participants.get(user.userId);
      if (!participant?.isHost) return;

      const gameType = room.currentGame.type;
      const gameState = room.currentGame.state;

      await clearGameState(matchId);

      // Calculate results
      const result = {
        gameType: gameType as any,
        scores: (gameState['scores'] as Record<string, number>) || {},
        xpAwarded: {},
        duration: Date.now() - room.currentGame.startedAt.getTime(),
      };

      broadcastToRoom(io, matchId, 'game:ended', result);

      console.log(`Game ${gameType} ended in match ${matchId}`);
    } catch (error) {
      console.error('game:end error:', error);
    }
  });

  // ==========================================
  // SPECTATOR EVENTS
  // ==========================================

  socket.on('spectator:join', async (matchId) => {
    // TODO: Implement spectator mode
    console.log(`User ${user.userId} wants to spectate ${matchId}`);
  });

  socket.on('spectator:leave', async () => {
    // TODO: Implement spectator mode
    console.log(`User ${user.userId} left spectating`);
  });

  socket.on('spectator:tip', async (data) => {
    // TODO: Implement tipping
    console.log(`User ${user.userId} tipped ${data.amount}`);
  });
}

// Process game action and return updated state
function processGameAction(
  currentState: Record<string, unknown>,
  action: { type: string; payload: Record<string, unknown>; odificuserId: string; timestamp: Date }
): Record<string, unknown> {
  // Generic game state processor
  // In production, this would be game-specific logic

  const newState = { ...currentState };

  switch (action.type) {
    case 'ANSWER':
      // Record answer
      const answers = (newState['answers'] as Record<string, unknown>) || {};
      answers[action.odificuserId] = action.payload['answer'];
      newState['answers'] = answers;
      break;

    case 'VOTE':
      // Record vote
      const votes = (newState['votes'] as Record<string, unknown>) || {};
      votes[action.odificuserId] = action.payload['vote'];
      newState['votes'] = votes;
      break;

    case 'NEXT_ROUND':
      // Advance to next round
      newState['round'] = ((newState['round'] as number) || 0) + 1;
      newState['answers'] = {};
      newState['votes'] = {};
      break;

    case 'UPDATE_SCORE':
      // Update scores
      const scores = (newState['scores'] as Record<string, number>) || {};
      const playerId = action.payload['playerId'] as string;
      const points = action.payload['points'] as number;
      scores[playerId] = (scores[playerId] || 0) + points;
      newState['scores'] = scores;
      break;

    default:
      // Store action in history for custom game logic
      const history = (newState['actionHistory'] as unknown[]) || [];
      history.push(action);
      newState['actionHistory'] = history;
  }

  return newState;
}
