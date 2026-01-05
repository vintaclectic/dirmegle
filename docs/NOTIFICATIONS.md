# Dirmegle Notification System Documentation

## Overview

The notification system provides real-time and persistent notifications for user engagement, including karma updates, achievements, tier promotions, game reminders, and system alerts.

## Notification Types

| Type | Description | Priority |
|------|-------------|----------|
| `karma_update` | XP gained/lost | Normal |
| `achievement_unlocked` | New achievement earned | Normal |
| `tier_promotion` | Tier upgrade | Normal |
| `game_reminder` | Upcoming game reminder | Normal |
| `event_reminder` | Event schedule reminder | Low |
| `match_ready` | Match is ready to join | High |
| `system_alert` | System announcements | Varies |
| `penalty` | Moderation penalties | High |

## Architecture

### Backend Components

1. **Notification Worker** (`packages/workers/src/workers/notification.worker.ts`)
   - Processes notification queue
   - Stores notifications in database
   - Handles idempotency

2. **Notification Routes** (`packages/api/src/routes/notifications.ts`)
   - REST API endpoints
   - CRUD operations
   - Pagination and filtering

3. **Queue System** (`packages/workers/src/queues/index.ts`)
   - BullMQ notification queue
   - Helper functions for creating notifications

### Frontend Components

1. **Notification Store** (`packages/frontend/src/stores/notificationStore.ts`)
   - Zustand state management
   - API integration
   - Real-time updates

2. **Notification Dropdown** (`packages/frontend/src/components/notifications/NotificationDropdown.tsx`)
   - Bell icon dropdown
   - Notification list
   - Mark as read actions

3. **Notification Toast** (`packages/frontend/src/components/notifications/NotificationToast.tsx`)
   - Real-time toast alerts
   - Auto-dismiss
   - Sound effects

## API Endpoints

### Get Notifications
```http
GET /api/notifications?limit=20&offset=0&read=all&type=karma_update
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "notifications": [
      {
        "id": "uuid",
        "type": "karma_update",
        "title": "Karma Gained!",
        "message": "You earned +50 karma",
        "metadata": { "amount": 50 },
        "read": false,
        "createdAt": "2025-01-05T..."
      }
    ],
    "total": 100,
    "limit": 20,
    "offset": 0,
    "hasMore": true
  }
}
```

### Get Unread Count
```http
GET /api/notifications/unread-count
Authorization: Bearer <token>
```

### Mark as Read
```http
PATCH /api/notifications/:id/read
Authorization: Bearer <token>
```

### Mark All as Read
```http
PATCH /api/notifications/read-all
Authorization: Bearer <token>
```

### Delete Notification
```http
DELETE /api/notifications/:id
Authorization: Bearer <token>
```

### Clear All
```http
DELETE /api/notifications/clear
Authorization: Bearer <token>
```

## Creating Notifications

### Using Queue Helpers

```typescript
import {
  notifyKarmaChange,
  notifyAchievement,
  notifyTierPromotion,
  notifyMatchReady,
  notifyGameReminder,
  notifyEventReminder
} from '@/queues';

// Karma change
await notifyKarmaChange(userId, 50, 'positive_vote');

// Achievement
await notifyAchievement(userId, 'Social Butterfly', '🦋');

// Tier promotion
await notifyTierPromotion(userId, 'bronze', 'silver');

// Match ready
await notifyMatchReady(userId, matchId, 'solo');

// Game reminder
await notifyGameReminder(userId, 'Trivia', '5 minutes');

// Event reminder
await notifyEventReminder(userId, 'Weekly Tournament', 'tomorrow');
```

### Using Direct API

```typescript
import { createNotification } from '@/routes/notifications';

createNotification(
  userId,
  'system_alert',
  'Welcome!',
  'Thanks for joining Dirmegle',
  { alertLevel: 'info' }
);
```

## Real-Time Notifications

### Socket Events

```typescript
// Server -> Client
socket.emit('notification:new', {
  id: 'uuid',
  type: 'karma_update',
  title: 'Karma Gained!',
  message: 'You earned +50 karma',
  metadata: { amount: 50 }
});

// Client handling
socket.on('notification:new', (notification) => {
  notificationStore.addNotification(notification);
});
```

## Frontend Integration

### Using the Notification Store

```typescript
import { useNotificationStore } from '@/stores/notificationStore';

function MyComponent() {
  const {
    notifications,
    unreadCount,
    fetchNotifications,
    markAsRead,
    markAllAsRead
  } = useNotificationStore();

  useEffect(() => {
    fetchNotifications();
  }, []);

  return (
    <div>
      <span>Unread: {unreadCount}</span>
      {notifications.map(n => (
        <NotificationItem
          key={n.id}
          notification={n}
          onRead={() => markAsRead(n.id)}
        />
      ))}
    </div>
  );
}
```

### Notification Icons

| Type | Icon |
|------|------|
| `karma_update` | TrendingUp |
| `achievement_unlocked` | Trophy |
| `tier_promotion` | Star |
| `game_reminder` | Gamepad2 |
| `event_reminder` | Calendar |
| `match_ready` | Users |
| `system_alert` | AlertCircle |

## Database Schema

```sql
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata TEXT,
  read INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(user_id, read);
```

## Sound Effects

Notifications can play a sound when received:

```typescript
// Settings
settings: {
  notificationsEnabled: true,
  soundEnabled: true
}

// Play sound
const audio = new Audio('/sounds/notification.mp3');
audio.volume = 0.5;
audio.play();
```
