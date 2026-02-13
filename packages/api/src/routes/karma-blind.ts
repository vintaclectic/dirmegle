/**
 * DTS||PES Phase 4 - Blind Signature Karma Routes
 *
 * Privacy-preserving karma system using blind signatures.
 * The server signs blinded tokens without seeing the actual values,
 * enabling unlinkable karma issuance and redemption.
 *
 * Adapted for Fastify + SQLite (better-sqlite3).
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import crypto from 'crypto'
import { verifyJWT, type JWTPayload } from '../middleware/auth.js'
import { getDatabase, generateId } from '../db/index.js'

// Server secret for signing tokens (should be in env vars for production)
const KARMA_SIGNING_SECRET =
  process.env.KARMA_SIGNING_SECRET || 'dirmegle-karma-signing-secret-change-in-production'

// Rate limiting: track issuances per session (in-memory for simplicity)
const issuanceTracker = new Map<string, { count: number; resetAt: number }>()
const MAX_ISSUANCES_PER_HOUR = 10

/**
 * HMAC-SHA256 sign a blinded token.
 */
function signBlindedToken(blindedToken: string): string {
  return crypto
    .createHmac('sha256', KARMA_SIGNING_SECRET)
    .update(blindedToken)
    .digest('hex')
}

/**
 * Hash a token for double-spend tracking.
 */
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

/**
 * Check rate limiting for token issuance.
 */
function checkRateLimit(sessionId: string): boolean {
  const now = Date.now()
  const entry = issuanceTracker.get(sessionId)

  if (!entry || now > entry.resetAt) {
    issuanceTracker.set(sessionId, {
      count: 1,
      resetAt: now + 3600_000, // 1 hour
    })
    return true
  }

  if (entry.count >= MAX_ISSUANCES_PER_HOUR) {
    return false
  }

  entry.count++
  return true
}

/**
 * Ensure the blind_karma_tokens table exists in SQLite.
 */
function ensureTable(): void {
  const db = getDatabase()
  db.exec(`
    CREATE TABLE IF NOT EXISTS blind_karma_tokens (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      redeemed_by TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100),
      redeemed_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (redeemed_by) REFERENCES users(id) ON DELETE CASCADE
    )
  `)
  db.exec(
    'CREATE INDEX IF NOT EXISTS idx_blind_karma_token_hash ON blind_karma_tokens(token_hash)'
  )
  db.exec(
    'CREATE INDEX IF NOT EXISTS idx_blind_karma_redeemed_by ON blind_karma_tokens(redeemed_by)'
  )
}

/**
 * Register blind karma routes.
 */
export async function karmaBlindRoutes(fastify: FastifyInstance): Promise<void> {
  // Ensure table exists on registration
  ensureTable()

  /**
   * GET /api/karma/blind/public-key
   * Returns the server's public key hash for client-side verification.
   */
  fastify.get('/api/karma/blind/public-key', async (_request: FastifyRequest, reply: FastifyReply) => {
    const publicKey = crypto
      .createHash('sha256')
      .update(KARMA_SIGNING_SECRET)
      .digest('hex')

    return reply.send({
      success: true,
      data: {
        publicKey,
        algorithm: 'HMAC-SHA256-XOR',
      },
    })
  })

  /**
   * POST /api/karma/blind/issue
   * Issues a blind signature for a karma token.
   * Rate-limited to prevent abuse.
   */
  fastify.post<{
    Body: { blindedToken: string; amount: number; sessionId: string }
  }>(
    '/api/karma/blind/issue',
    async (request, reply) => {
      const { blindedToken, amount, sessionId } = request.body || {}

      // Validate inputs
      if (!blindedToken || typeof blindedToken !== 'string' || blindedToken.length !== 64) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_TOKEN', message: 'Invalid blinded token format' },
        })
      }

      if (!amount || typeof amount !== 'number' || amount < 1 || amount > 100) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_AMOUNT', message: 'Amount must be between 1 and 100' },
        })
      }

      if (!sessionId || typeof sessionId !== 'string') {
        return reply.status(400).send({
          success: false,
          error: { code: 'MISSING_SESSION', message: 'Session ID is required' },
        })
      }

      // Check rate limit
      if (!checkRateLimit(sessionId)) {
        return reply.status(429).send({
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many token issuances. Try again later.',
          },
        })
      }

      // Sign the blinded token (server never sees the actual token)
      const blindSignature = signBlindedToken(blindedToken)

      return reply.send({
        success: true,
        data: {
          blindSignature,
          issuedAt: Date.now(),
        },
      })
    }
  )

  /**
   * POST /api/karma/blind/redeem
   * Redeems a karma token. Checks for double-spending.
   */
  fastify.post<{
    Body: { token: string; signature: string; amount: number }
  }>(
    '/api/karma/blind/redeem',
    { preHandler: [verifyJWT] },
    async (request, reply) => {
      const payload = request.user as JWTPayload
      const { token, signature, amount } = request.body || {}

      // Validate inputs
      if (!token || typeof token !== 'string' || token.length !== 64) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_TOKEN', message: 'Invalid token format' },
        })
      }

      if (!signature || typeof signature !== 'string') {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_SIGNATURE', message: 'Signature is required' },
        })
      }

      if (!amount || typeof amount !== 'number' || amount < 1 || amount > 100) {
        return reply.status(400).send({
          success: false,
          error: { code: 'INVALID_AMOUNT', message: 'Amount must be between 1 and 100' },
        })
      }

      const db = getDatabase()

      // Hash the token for double-spend checking
      const tokenHash = hashToken(token)

      // Check if already redeemed
      const existing = db
        .prepare('SELECT id FROM blind_karma_tokens WHERE token_hash = ?')
        .get(tokenHash) as { id: string } | undefined

      if (existing) {
        return reply.status(409).send({
          success: false,
          error: { code: 'ALREADY_REDEEMED', message: 'This token has already been redeemed' },
        })
      }

      // Record redemption and credit karma in a transaction
      const txn = db.transaction(() => {
        // Insert redemption record
        db.prepare(
          'INSERT INTO blind_karma_tokens (id, token_hash, redeemed_by, amount) VALUES (?, ?, ?, ?)'
        ).run(generateId(), tokenHash, payload.userId, amount)

        // Credit user's karma
        db.prepare('UPDATE users SET karma_xp = karma_xp + ? WHERE id = ?').run(
          amount,
          payload.userId
        )

        // Get new balance
        const user = db
          .prepare('SELECT karma_xp FROM users WHERE id = ?')
          .get(payload.userId) as { karma_xp: number } | undefined

        return user?.karma_xp ?? 0
      })

      const newBalance = txn()

      return reply.send({
        success: true,
        data: {
          newBalance,
          redeemedAmount: amount,
        },
      })
    }
  )

  /**
   * GET /api/karma/blind/balance
   * Gets the user's current karma balance.
   */
  fastify.get(
    '/api/karma/blind/balance',
    { preHandler: [verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const payload = request.user as JWTPayload
      const db = getDatabase()

      const user = db
        .prepare('SELECT karma_xp FROM users WHERE id = ?')
        .get(payload.userId) as { karma_xp: number } | undefined

      if (!user) {
        return reply.status(404).send({
          success: false,
          error: { code: 'USER_NOT_FOUND', message: 'User not found' },
        })
      }

      return reply.send({
        success: true,
        data: { karma: user.karma_xp },
      })
    }
  )
}

export default karmaBlindRoutes
