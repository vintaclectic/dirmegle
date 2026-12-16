import { randomUUID } from 'crypto';
import type { MatchmakingRequest, UserProfile, GameType } from '@dirmegle/shared';
import {
  initializeGame,
  processGameAction as processSharedGameAction,
  isGameComplete,
  getGameResult,
} from '@dirmegle/shared';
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
  leaveAllQueues,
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
import { reportMatchStarted } from '../services/matchReporter.js';
import { getSafety, sendReport, sharedMatch, suspensionMessage } from '../services/safety.js';
import { getSocketByUserId } from './handlers.js';

// Map of active game contexts for proper game logic
const gameContexts = new Map<string, ReturnType<typeof initializeGame>>();

/** Relay only inside a match: knowing someone's id must not let you call them. */
function getSocketInMatch(userId: string, matchId: string): SignalingSocket | undefined {
  const target = getSocketByUserId(userId);
  return target?.data.currentMatchId === matchId ? target : undefined;
}

const NO_XP = { timeBonus: 0, voteBonus: 0, gameBonus: 0, streakBonus: 0, firstMatchBonus: 0 };
const NO_VOTES = { positive: 0, negative: 0, funny: 0, interesting: 0 };

/** Take someone out of their match after a report, with no XP. */
async function leaveMatch(io: SignalingServer, target: SignalingSocket, userId: string, reason: string): Promise<void> {
  const matchId = target.data.currentMatchId;
  if (!matchId) return;
  const result = await removeParticipant(matchId, userId);
  target.data.currentMatchId = undefined;
  if (result.room) broadcastToRoom(io, matchId, 'match:participant_left', { odificuserId: userId, reason });
  target.emit('match:ended', {
    matchId, duration: 0, xpEarned: 0, xpBreakdown: NO_XP, votesReceived: NO_VOTES, gamesPlayed: 0,
  });
}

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
    console.log(`[DEBUG] matchmaking:join from ${user.username} (${user.userId})`);
    console.log(`[DEBUG] socket.data.currentMatchId: ${socket.data.currentMatchId}`);

    try {
      // Check if already in queue
      const existingQueue = await isUserInQueue(user.userId);
      console.log(`[DEBUG] isUserInQueue result: ${existingQueue}`);

      if (existingQueue) {
        console.log(`[DEBUG] BLOCKING: User ${user.username} already in queue ${existingQueue}`);
        socket.emit('matchmaking:error', {
          code: 'ALREADY_IN_QUEUE',
          message: 'You are already in a matchmaking queue',
        });
        return;
      }

      // Check if in active match - verify the room actually exists
      if (socket.data.currentMatchId) {
        console.log(`[DEBUG] User has currentMatchId: ${socket.data.currentMatchId}`);
        const room = await getRoomOrLoad(socket.data.currentMatchId);
        console.log(`[DEBUG] Room exists: ${!!room}, User in room: ${room?.participants.has(user.userId)}`);

        if (!room || !room.participants.has(user.userId)) {
          // Stale match state - clear it
          console.log(`Clearing stale match state for user ${user.username}: ${socket.data.currentMatchId}`);
          socket.data.currentMatchId = undefined;
        } else {
          console.log(`[DEBUG] BLOCKING: User ${user.username} in active match ${socket.data.currentMatchId}`);
          socket.emit('matchmaking:error', {
            code: 'IN_MATCH',
            message: 'You must leave your current match first',
          });
          return;
        }
      }

      const safety = await getSafety(user.userId);
      if (!safety.exists || safety.suspendedUntil) {
        socket.emit('matchmaking:error', {
          code: 'SUSPENDED',
          message: safety.exists ? suspensionMessage(safety) : 'This account no longer exists.',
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
        sex: (request as any).sex,
        countryCode: (request as any).countryCode,
        preferCountry: (request as any).preferCountry || 'worldwide',
        preferSex: (request as any).preferSex || 'both',
        blocked: safety.blocked,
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

        // Persist the live match so `inMatchNow()` and the growth counters
        // reflect reality. Fire-and-forget — never delays the connection.
        reportMatchStarted(room);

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

  // Report someone met in the last 30 minutes. Always answers via `ack`, so the
  // page only ever says "received" when the report is really stored.
  socket.on('match:report', async (report, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      const reportedId = String(report?.odificuserId ?? '');
      const matchId = await sharedMatch(user.userId, reportedId);
      if (!matchId) return reply({ ok: false, message: 'You can only report someone you were matched with in the last 30 minutes.' });

      const result = await sendReport({
        reporterId: user.userId,
        reportedId,
        matchId,
        reason: String(report.reason),
        details: typeof report.details === 'string' ? report.details.slice(0, 500) : undefined,
        block: report.block !== false,
      });
      if (result.status === 'unknown_user') return reply({ ok: false, message: 'That account no longer exists.' });
      if (result.status === 'limited') {
        reply({ ok: false, message: 'You have reached today\'s report limit. They are blocked if you ticked the box.' });
      } else {
        reply({ ok: true, suspended: result.suspended });
      }

      const reported = getSocketByUserId(reportedId);
      if (result.suspended && reported) {
        const held = await getSafety(reportedId);
        await leaveAllQueues(reportedId);
        await leaveMatch(io, reported, reportedId, 'removed');
        reported.emit('matchmaking:error', { code: 'SUSPENDED', message: suspensionMessage(held) });
      }
      if (socket.data.currentMatchId === matchId) await leaveMatch(io, socket, user.userId, 'left');
    } catch (error) {
      console.error('match:report error:', error);
      reply({ ok: false, message: 'Your report could not be saved. Please try again.' });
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
  // WebRTC SIGNALING EVENTS (ULTRA-FAST PATH)
  // These events are designed for minimal latency - no async, no DB
  // ==========================================

  // Legacy RTC events for backwards compatibility
  socket.on('rtc:offer', (data) => {
    const matchId = socket.data.currentMatchId;
    if (!matchId) return;

    const targetSocket = getSocketInMatch(data.odificuserToUserId, matchId);
    if (targetSocket) {
      targetSocket.emit('rtc:offer', {
        fromUserId: user.userId,
        offer: data.offer,
      });
    }
  });

  socket.on('rtc:answer', (data) => {
    const matchId = socket.data.currentMatchId;
    if (!matchId) return;

    const targetSocket = getSocketInMatch(data.odificuserToUserId, matchId);
    if (targetSocket) {
      targetSocket.emit('rtc:answer', {
        fromUserId: user.userId,
        answer: data.answer,
      });
    }
  });

  socket.on('rtc:ice_candidate', (data) => {
    const matchId = socket.data.currentMatchId;
    if (!matchId) return;

    const targetSocket = getSocketInMatch(data.odificuserToUserId, matchId);
    if (targetSocket) {
      targetSocket.emit('rtc:ice_candidate', {
        fromUserId: user.userId,
        candidate: data.candidate,
      });
    }
  });

  // NEW: Modern WebRTC signaling events with better naming
  // webrtc:offer - Relay SDP offer to target user
  socket.on('webrtc:offer', (data: { targetUserId: string; sdp: RTCSessionDescriptionInit }) => {
    const matchId = socket.data.currentMatchId;
    if (!matchId) {
      console.log(`[WebRTC] Offer rejected - user ${user.username} not in match`);
      return;
    }

    const targetSocket = getSocketInMatch(data.targetUserId, matchId);
    if (targetSocket) {
      console.log(`[WebRTC] Relaying offer from ${user.username} to ${data.targetUserId}`);
      targetSocket.emit('webrtc:offer', {
        fromUserId: user.userId,
        sdp: data.sdp,
      });
    } else {
      console.log(`[WebRTC] Target socket not found for ${data.targetUserId}`);
    }
  });

  // webrtc:answer - Relay SDP answer to target user
  socket.on('webrtc:answer', (data: { targetUserId: string; sdp: RTCSessionDescriptionInit }) => {
    const matchId = socket.data.currentMatchId;
    if (!matchId) {
      console.log(`[WebRTC] Answer rejected - user ${user.username} not in match`);
      return;
    }

    const targetSocket = getSocketInMatch(data.targetUserId, matchId);
    if (targetSocket) {
      console.log(`[WebRTC] Relaying answer from ${user.username} to ${data.targetUserId}`);
      targetSocket.emit('webrtc:answer', {
        fromUserId: user.userId,
        sdp: data.sdp,
      });
    } else {
      console.log(`[WebRTC] Target socket not found for ${data.targetUserId}`);
    }
  });

  // webrtc:ice-candidate - Relay ICE candidate to target user
  socket.on('webrtc:ice-candidate', (data: { targetUserId: string; candidate: RTCIceCandidateInit }) => {
    const matchId = socket.data.currentMatchId;
    if (!matchId) return; // Silent fail for ICE - less critical

    const targetSocket = getSocketInMatch(data.targetUserId, matchId);
    if (targetSocket) {
      console.log(`[WebRTC] Relaying ICE candidate from ${user.username} to ${data.targetUserId}`);
      targetSocket.emit('webrtc:ice-candidate', {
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

  // Chat message (supports both plaintext and E2EE encrypted messages)
  socket.on('chat:message', async (message) => {
    try {
      const matchId = socket.data.currentMatchId;
      if (!matchId) return;

      // Basic message validation
      if (!message.text) return;

      // For encrypted messages, allow larger payloads (base64 overhead)
      // but still enforce a reasonable limit to prevent abuse
      const maxLength = message.encrypted ? 2000 : 500;
      if (message.text.length > maxLength) return;

      if (message.encrypted) {
        // E2EE message -- relay the ciphertext blob as-is
        // SECURITY: Never log encrypted message content
        console.log(`[E2EE] Relaying encrypted chat message from ${user.username} in match ${matchId}`);

        broadcastToRoom(
          io,
          matchId,
          'chat:message',
          {
            fromUserId: user.userId,
            username: user.username,
            text: message.text, // ciphertext -- opaque to server
            encrypted: true,
            nonce: message.nonce,
            counter: message.counter,
            timestamp: new Date(),
          },
          user.userId
        );
      } else {
        // Plaintext fallback for clients that don't support E2EE yet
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
      }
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
      if (!participant?.isHost) {
        console.log(`[Game] Non-host ${user.username} tried to start game`);
        return;
      }

      // Get participant IDs
      const participants = Array.from(room.participants.keys());

      console.log(`[Game] Starting ${gameType} with participants:`, participants);

      // Use the shared game engine to initialize game with proper content
      try {
        const gameContext = initializeGame(gameType as GameType, participants);
        gameContexts.set(matchId, gameContext);

        // Build state to send to clients (includes actual game content)
        const initialState: Record<string, unknown> = {
          gameType: gameContext.gameType,
          round: gameContext.round,
          maxRounds: gameContext.maxRounds,
          players: gameContext.participants,
          scores: gameContext.scores,
          ...gameContext.state, // This includes optionA, optionB, prompt, etc.
        };

        await setGameState(matchId, gameType, initialState);

        broadcastToRoom(io, matchId, 'game:started', {
          gameType,
          state: initialState,
        });

        console.log(`[Game] ${gameType} started in match ${matchId} with state:`, gameContext.state);
      } catch (initError) {
        console.error(`[Game] Failed to initialize ${gameType}:`, initError);
        // Fallback to basic state if game type not supported
        const fallbackState: Record<string, unknown> = {
          gameType,
          round: 1,
          maxRounds: 5,
          players: participants,
          scores: participants.reduce((acc, p) => ({ ...acc, [p]: 0 }), {}),
        };

        await setGameState(matchId, gameType, fallbackState);
        broadcastToRoom(io, matchId, 'game:started', {
          gameType,
          state: fallbackState,
        });
      }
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

      // Build full action with user info
      const fullAction = {
        ...action,
        odificuserId: user.userId,
        timestamp: new Date(),
      };

      console.log(`[Game] Action from ${user.username}:`, fullAction);

      // Try to use shared game engine if we have a context
      const gameContext = gameContexts.get(matchId);
      let updatedState: Record<string, unknown>;

      if (gameContext) {
        // Use shared game engine for proper state transitions
        const newContext = processSharedGameAction(gameContext, fullAction);
        gameContexts.set(matchId, newContext);

        updatedState = {
          gameType: newContext.gameType,
          round: newContext.round,
          maxRounds: newContext.maxRounds,
          players: newContext.participants,
          scores: newContext.scores,
          ...newContext.state,
        };

        // Check if game is complete
        if (isGameComplete(newContext)) {
          const result = getGameResult(newContext);
          gameContexts.delete(matchId);
          await clearGameState(matchId);

          broadcastToRoom(io, matchId, 'game:ended', result);
          console.log(`[Game] Game ended with result:`, result);
          return;
        }
      } else {
        // Fallback to simple state processor
        updatedState = processGameAction(room.currentGame.state, fullAction);
      }

      await setGameState(matchId, room.currentGame.type, updatedState);
      broadcastToRoom(io, matchId, 'game:state_updated', updatedState);

      console.log(`[Game] State updated:`, updatedState);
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
      if (!participant?.isHost) {
        console.log(`[Game] Non-host ${user.username} tried to end game`);
        return;
      }

      const gameType = room.currentGame.type;

      // Try to get proper result from game context
      const gameContext = gameContexts.get(matchId);
      let result;

      if (gameContext) {
        result = getGameResult(gameContext);
        gameContexts.delete(matchId);
      } else {
        // Fallback result
        const gameState = room.currentGame.state;
        result = {
          gameType: gameType as any,
          scores: (gameState['scores'] as Record<string, number>) || {},
          xpAwarded: {},
          duration: Date.now() - room.currentGame.startedAt.getTime(),
        };
      }

      await clearGameState(matchId);
      broadcastToRoom(io, matchId, 'game:ended', result);

      console.log(`[Game] ${gameType} ended in match ${matchId} with result:`, result);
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
