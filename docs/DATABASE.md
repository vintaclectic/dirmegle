# Dirmegle Database Documentation

## Overview

Dirmegle uses SQLite with better-sqlite3 for persistent data storage. The database is optimized for read-heavy workloads with WAL mode enabled.

## Schema

### Users Table

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL DEFAULT '',
  google_id TEXT UNIQUE,
  github_id TEXT UNIQUE,
  karma_xp INTEGER NOT NULL DEFAULT 0,
  tier TEXT NOT NULL DEFAULT 'newbie',
  avatar_url TEXT,
  interests TEXT NOT NULL DEFAULT '[]',
  vibe_tags TEXT NOT NULL DEFAULT '[]',
  moderation_score INTEGER NOT NULL DEFAULT 100,
  cosmetics TEXT NOT NULL DEFAULT '{"badgeIds":[]}',
  stats TEXT NOT NULL DEFAULT '{"totalMatches":0,...}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_active_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### Sessions Table

```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

### Matches Table

```sql
CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting',
  participants TEXT NOT NULL DEFAULT '[]',
  started_at TEXT,
  ended_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

### Karma Transactions Table

```sql
CREATE TABLE karma_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

### Reports Table

```sql
CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  reported_id TEXT NOT NULL,
  match_id TEXT,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (reporter_id) REFERENCES users(id),
  FOREIGN KEY (reported_id) REFERENCES users(id),
  FOREIGN KEY (match_id) REFERENCES matches(id)
);
```

### Notifications Table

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
```

### Blind Karma Tokens Table (DTS||PES Phase 4)

```sql
CREATE TABLE blind_karma_tokens (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  amount INTEGER NOT NULL,
  redeemed_by TEXT,
  redeemed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (redeemed_by) REFERENCES users(id) ON DELETE SET NULL
);
```

Used for double-spend prevention in the blind signature karma system. The `token_hash` is the SHA-256 hash of the raw token, stored on redemption. The server never sees the original token during issuance (only the blinded version), preserving unlinkability.

## Indexes

```sql
-- Users
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_karma_xp ON users(karma_xp DESC);
CREATE INDEX idx_users_tier ON users(tier);

-- Sessions
CREATE INDEX idx_sessions_user_id ON sessions(user_id);
CREATE INDEX idx_sessions_token ON sessions(token);

-- Karma Transactions
CREATE INDEX idx_karma_user_id ON karma_transactions(user_id);
CREATE INDEX idx_karma_created_at ON karma_transactions(created_at DESC);

-- Notifications
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(user_id, read);
```

## Tier System

| Tier | XP Required |
|------|-------------|
| Bronze | 0 |
| Silver | 500 |
| Gold | 2,000 |
| Platinum | 5,000 |
| Diamond | 10,000 |
| Master | 20,000 |
| Legend | 50,000 |

## Configuration

```javascript
// Performance optimizations
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('synchronous = NORMAL');
db.pragma('cache_size = -64000'); // 64MB
db.pragma('temp_store = MEMORY');
db.pragma('mmap_size = 268435456'); // 256MB
```
