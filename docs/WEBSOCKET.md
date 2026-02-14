# Dirmegle WebSocket Documentation

## Connection

```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:4501', {
  auth: {
    token: 'jwt-token'
  }
});
```

## Events

### Client → Server

#### Matchmaking

| Event | Payload | Description |
|-------|---------|-------------|
| `matchmaking:join` | `{ mode, interests, vibe }` | Join matchmaking queue |
| `matchmaking:cancel` | - | Leave matchmaking queue |
| `match:ready` | - | Signal ready state |
| `match:skip` | - | Skip current match |

#### WebRTC Signaling (Modern)

| Event | Payload | Description |
|-------|---------|-------------|
| `webrtc:offer` | `{ targetUserId, sdp }` | Send SDP offer to target user |
| `webrtc:answer` | `{ targetUserId, sdp }` | Send SDP answer to target user |
| `webrtc:ice-candidate` | `{ targetUserId, candidate }` | Send ICE candidate to target user |

#### WebRTC Signaling (Legacy)

| Event | Payload | Description |
|-------|---------|-------------|
| `rtc:offer` | `{ targetId, sdp }` | Send WebRTC offer |
| `rtc:answer` | `{ targetId, sdp }` | Send WebRTC answer |
| `rtc:ice_candidate` | `{ targetId, candidate }` | Send ICE candidate |

#### Chat

| Event | Payload | Description |
|-------|---------|-------------|
| `chat:message` | `{ content }` | Send plaintext chat message |
| `chat:message` | `{ content, encrypted, nonce, counter }` | Send E2EE chat message (Phase 3) |
| `chat:typing` | `{ isTyping }` | Typing indicator |

#### Games

| Event | Payload | Description |
|-------|---------|-------------|
| `game:start` | `{ gameType }` | Start a mini-game |
| `game:action` | `{ action, data }` | Game action |

### Server → Client

#### Matchmaking

| Event | Payload | Description |
|-------|---------|-------------|
| `matchmaking:found` | `{ matchId, participants }` | Match found |
| `matchmaking:error` | `{ code, message }` | Matchmaking error |
| `matchmaking:queue_update` | `{ position, estimated }` | Queue position update |

#### Match

| Event | Payload | Description |
|-------|---------|-------------|
| `match:joined` | `{ matchId, room }` | Successfully joined match |
| `match:ended` | `{ summary }` | Match ended summary |
| `match:participant_left` | `{ participantId }` | Participant left |

#### WebRTC Signaling (Modern)

| Event | Payload | Description |
|-------|---------|-------------|
| `webrtc:offer` | `{ fromUserId, sdp }` | Receive SDP offer from peer |
| `webrtc:answer` | `{ fromUserId, sdp }` | Receive SDP answer from peer |
| `webrtc:ice-candidate` | `{ fromUserId, candidate }` | Receive ICE candidate from peer |

#### WebRTC Signaling (Legacy)

| Event | Payload | Description |
|-------|---------|-------------|
| `rtc:offer` | `{ fromId, sdp }` | Receive WebRTC offer |
| `rtc:answer` | `{ fromId, sdp }` | Receive WebRTC answer |
| `rtc:ice_candidate` | `{ fromId, candidate }` | Receive ICE candidate |

#### Chat

| Event | Payload | Description |
|-------|---------|-------------|
| `chat:message` | `{ from, content, timestamp }` | Receive plaintext chat message |
| `chat:message` | `{ from, content, encrypted, nonce, counter, timestamp }` | Receive E2EE chat message |
| `chat:typing` | `{ userId, isTyping }` | Typing indicator |

### E2EE Data Channel Messages (Phase 3)

These messages are sent peer-to-peer via WebRTC DataChannel, not through the signaling server:

| Message Type | Payload | Description |
|-------------|---------|-------------|
| `e2ee:pubkey` | `{ type, publicKey }` | Exchange Curve25519 public keys for ECDH |
| `chat:encrypted` | `{ type, content, nonce, counter }` | Encrypted chat message via data channel |
| `chat` | `{ type, content }` | Plaintext chat message via data channel |

#### Notifications

| Event | Payload | Description |
|-------|---------|-------------|
| `notification:new` | `{ id, type, title, message }` | New notification |
| `xp:earned` | `{ amount, reason, total }` | XP gain notification |

## Match Modes

| Mode | Description |
|------|-------------|
| `solo` | 1v1 video chat |
| `duo` | 2v2 group chat |
| `trio` | 3v3 group chat |
| `party` | 4+ party mode |

## Connection States

```typescript
type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';
```

## Error Handling

```javascript
socket.on('error', (error) => {
  console.error('Socket error:', error);
});

socket.on('matchmaking:error', ({ code, message }) => {
  // Handle matchmaking-specific errors
});
```
