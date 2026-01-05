# Dirmegle Authentication Documentation

## Overview

Dirmegle supports multiple authentication methods including email/password and OAuth providers (Google, GitHub).

## Authentication Methods

### Email/Password

Standard registration and login with email and password.

```typescript
// Register
POST /api/auth/register
{
  "username": "string",
  "email": "string",
  "password": "string"
}

// Login
POST /api/auth/login
{
  "email": "string",
  "password": "string"
}
```

### OAuth Providers

#### Google OAuth
```
GET /api/oauth/google
GET /api/oauth/google/callback?code=...&state=...
```

#### GitHub OAuth
```
GET /api/oauth/github
GET /api/oauth/github/callback?code=...&state=...
```

## JWT Token

### Token Structure
```typescript
{
  userId: string;
  email: string;
  username: string;
  iat: number;
  exp: number;
}
```

### Token Configuration
- Algorithm: HS256
- Expiry: 7 days
- Storage: HTTP-only cookie + localStorage

### Usage
```javascript
// Include in requests
headers: {
  'Authorization': `Bearer ${token}`
}
```

## Session Management

### Session Storage
Sessions are stored in SQLite with the following fields:
- `id`: Session UUID
- `user_id`: User reference
- `token`: JWT token
- `expires_at`: Expiration timestamp
- `created_at`: Creation timestamp

### Session Cleanup
- Expired sessions are cleaned every hour by the cleanup worker
- Sessions are invalidated on logout

## Password Security

### Hashing
```typescript
// Password hashing with salt
const salt = crypto.randomBytes(32).toString('hex');
const hash = crypto.createHash('sha256')
  .update(password + salt)
  .digest('hex');
```

### Verification
Uses timing-safe comparison to prevent timing attacks:
```typescript
crypto.timingSafeEqual(
  Buffer.from(storedHash),
  Buffer.from(computedHash)
)
```

## Rate Limiting

| Endpoint | Limit |
|----------|-------|
| `/api/auth/login` | 10/minute |
| `/api/auth/register` | 5/minute |
| `/api/oauth/*` | 20/minute |
| General API | 100/minute |

## Security Headers

```typescript
// CORS configuration
cors({
  origin: ['http://localhost:4502'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
})
```

## Error Codes

| Code | Description |
|------|-------------|
| `UNAUTHORIZED` | No token provided |
| `TOKEN_EXPIRED` | JWT has expired |
| `INVALID_TOKEN` | Malformed/invalid token |
| `INVALID_CREDENTIALS` | Wrong email/password |
| `USER_NOT_FOUND` | Account doesn't exist |
| `EMAIL_EXISTS` | Email already registered |
| `USERNAME_EXISTS` | Username taken |
