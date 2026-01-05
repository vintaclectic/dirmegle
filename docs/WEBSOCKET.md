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

#### WebRTC Signaling

| Event | Payload | Description |
|-------|---------|-------------|
| `rtc:offer` | `{ targetId, sdp }` | Send WebRTC offer |
| `rtc:answer` | `{ targetId, sdp }` | Send WebRTC answer |
| `rtc:ice_candidate` | `{ targetId, candidate }` | Send ICE candidate |

#### Chat

| Event | Payload | Description |
|-------|---------|-------------|
| `chat:message` | `{ content }` | Send chat message |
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

#### WebRTC Signaling

| Event | Payload | Description |
|-------|---------|-------------|
| `rtc:offer` | `{ fromId, sdp }` | Receive WebRTC offer |
| `rtc:answer` | `{ fromId, sdp }` | Receive WebRTC answer |
| `rtc:ice_candidate` | `{ fromId, candidate }` | Receive ICE candidate |

#### Chat

| Event | Payload | Description |
|-------|---------|-------------|
| `chat:message` | `{ from, content, timestamp }` | Receive chat message |
| `chat:typing` | `{ userId, isTyping }` | Typing indicator |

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
