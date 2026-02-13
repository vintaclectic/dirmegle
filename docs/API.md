# Dirmegle API Documentation

## Base URL

```
http://localhost:4500
```

## Authentication

All authenticated endpoints require a JWT token in the Authorization header:
```
Authorization: Bearer <token>
```

## Endpoints

### Authentication

#### Register User
```http
POST /api/auth/register
Content-Type: application/json

{
  "username": "string",
  "email": "string",
  "password": "string"
}
```

#### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "string",
  "password": "string"
}
```

#### Get Current User
```http
GET /api/auth/me
Authorization: Bearer <token>
```

#### Logout
```http
POST /api/auth/logout
Authorization: Bearer <token>
```

### OAuth

#### Google OAuth
```http
GET /api/oauth/google
GET /api/oauth/google/callback
```

#### GitHub OAuth
```http
GET /api/oauth/github
GET /api/oauth/github/callback
```

### Users

#### Get User Profile
```http
GET /api/users/:id/profile
```

#### Update Profile
```http
PATCH /api/users/me
Authorization: Bearer <token>
Content-Type: application/json

{
  "username": "string",
  "avatarUrl": "string",
  "interests": ["string"]
}
```

#### Get User Stats
```http
GET /api/users/me/stats
Authorization: Bearer <token>
```

### Karma

#### Get Karma Transactions
```http
GET /api/karma/transactions
Authorization: Bearer <token>
```

#### Get Tier Info
```http
GET /api/karma/tier-info
Authorization: Bearer <token>
```

#### Get Leaderboard
```http
GET /api/leaderboard
```

### Notifications

#### Get Notifications
```http
GET /api/notifications?limit=20&offset=0&read=all
Authorization: Bearer <token>
```

#### Get Unread Count
```http
GET /api/notifications/unread-count
Authorization: Bearer <token>
```

#### Mark as Read
```http
PATCH /api/notifications/:id/read
Authorization: Bearer <token>
```

#### Mark All as Read
```http
PATCH /api/notifications/read-all
Authorization: Bearer <token>
```

#### Delete Notification
```http
DELETE /api/notifications/:id
Authorization: Bearer <token>
```

#### Clear All Notifications
```http
DELETE /api/notifications/clear
Authorization: Bearer <token>
```

### Blind Karma (DTS||PES Phase 4)

#### Get Server Public Key
```http
GET /api/karma/blind/public-key
```

**Response:**
```json
{
  "success": true,
  "publicKey": "hex-encoded-key"
}
```

#### Issue Blind-Signed Token
```http
POST /api/karma/blind/issue
Authorization: Bearer <token>
Content-Type: application/json

{
  "blindedToken": "hex-encoded-blinded-token",
  "amount": 10
}
```

**Response:**
```json
{
  "success": true,
  "blindedSignature": "hex-encoded-signature"
}
```

Rate limited to 10 issuances per hour per session.

#### Redeem Token
```http
POST /api/karma/blind/redeem
Authorization: Bearer <token>
Content-Type: application/json

{
  "token": "hex-encoded-token",
  "signature": "hex-encoded-signature",
  "amount": 10
}
```

**Response:**
```json
{
  "success": true,
  "credited": 10
}
```

Server verifies signature and checks for double-spend before crediting XP.

#### Get Blind Karma Balance
```http
GET /api/karma/blind/balance
Authorization: Bearer <token>
```

### Contact

#### Send Contact Message
```http
POST /api/contact
Content-Type: application/json

{
  "name": "string",
  "email": "string",
  "subject": "string",
  "message": "string"
}
```

## Response Format

### Success Response
```json
{
  "success": true,
  "data": { ... }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message"
  }
}
```

## Error Codes

| Code | Description |
|------|-------------|
| `UNAUTHORIZED` | Authentication required |
| `TOKEN_EXPIRED` | JWT token has expired |
| `INVALID_TOKEN` | Invalid authentication token |
| `VALIDATION_ERROR` | Invalid request data |
| `NOT_FOUND` | Resource not found |
| `RATE_LIMIT_EXCEEDED` | Too many requests |
