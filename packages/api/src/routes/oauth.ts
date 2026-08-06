/**
 * OAuth Routes
 * Handles Google and GitHub OAuth authentication
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { getDatabase, generateId, stringifyJsonField } from '../db/index.js';
import type { DbUser } from '../db/schema.js';
import type { UserTier, UserStats, UserCosmetics } from '@dirmegle/shared';

// Environment configuration
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_CALLBACK_URL = process.env.GOOGLE_CALLBACK_URL || 'http://localhost:4500/api/auth/google/callback';

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || '';
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || '';
const GITHUB_CALLBACK_URL = process.env.GITHUB_CALLBACK_URL || 'http://localhost:4500/api/auth/github/callback';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:4502';

interface GoogleTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  id_token: string;
}

interface GoogleUserInfo {
  id: string;
  email: string;
  verified_email: boolean;
  name: string;
  given_name: string;
  family_name: string;
  picture: string;
}

interface GitHubTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
}

interface GitHubUser {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
  avatar_url: string;
}

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
  visibility: string | null;
}

/**
 * Create or update user from OAuth provider
 */
async function findOrCreateOAuthUser(
  fastify: FastifyInstance,
  provider: 'google' | 'github',
  providerId: string,
  email: string,
  username: string,
  avatarUrl?: string
): Promise<{ user: any; token: string; isNewUser: boolean }> {
  const db = getDatabase();

  // Check if user exists with this provider ID
  let user = db
    .prepare(`SELECT * FROM users WHERE ${provider}_id = ?`)
    .get(providerId) as DbUser | undefined;

  let isNewUser = false;

  if (!user) {
    // Check if user exists with this email
    user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase()) as
      | DbUser
      | undefined;

    if (user) {
      // Link provider to existing account
      db.prepare(`UPDATE users SET ${provider}_id = ? WHERE id = ?`).run(providerId, user.id);
    } else {
      // Create new user
      isNewUser = true;
      const userId = generateId();

      // Ensure unique username
      let finalUsername = username;
      let counter = 1;
      while (db.prepare('SELECT id FROM users WHERE username = ?').get(finalUsername)) {
        finalUsername = `${username}${counter}`;
        counter++;
      }

      const defaultStats: UserStats = {
        totalMatches: 0,
        totalTime: 0,
        positiveVotes: 0,
        negativeVotes: 0,
        gamesPlayed: 0,
        gamesWon: 0,
        reportsReceived: 0,
        reportsSubmitted: 0,
      };
      const defaultCosmetics: UserCosmetics = {
        badgeIds: [],
      };

      const insertUser = db.prepare(`
        INSERT INTO users (id, username, email, password_hash, ${provider}_id, avatar_url, stats, cosmetics)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertUser.run(
        userId,
        finalUsername,
        email.toLowerCase(),
        '', // No password for OAuth users
        providerId,
        avatarUrl || null,
        stringifyJsonField(defaultStats),
        stringifyJsonField(defaultCosmetics)
      );

      user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as DbUser;
    }
  }

  if (!user) {
    throw new Error('Failed to create or find user');
  }

  // Update last active
  db.prepare("UPDATE users SET last_active_at = datetime('now') WHERE id = ?").run(user.id);

  // Generate JWT token
  const token = fastify.jwt.sign(
    {
      userId: user.id,
      email: user.email,
      username: user.username,
      tier: user.tier as UserTier,
    },
    { expiresIn: '7d' }
  );

  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      karmaXP: user.karma_xp,
      tier: user.tier,
      avatarUrl: user.avatar_url,
    },
    token,
    isNewUser,
  };
}

/**
 * Register OAuth routes
 */
export async function oauthRoutes(fastify: FastifyInstance): Promise<void> {
  // ============ GOOGLE OAUTH ============

  /**
   * GET /api/auth/google
   * Redirect to Google OAuth consent screen
   */
  fastify.get('/api/auth/google', async (_request: FastifyRequest, reply: FastifyReply) => {
    if (!GOOGLE_CLIENT_ID) {
      return reply.status(500).send({
        success: false,
        error: { code: 'OAUTH_NOT_CONFIGURED', message: 'Google OAuth is not configured' },
      });
    }

    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: GOOGLE_CALLBACK_URL,
      response_type: 'code',
      scope: 'email profile openid',
      access_type: 'offline',
      prompt: 'consent',
    });

    return reply.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  });

  /**
   * GET /api/auth/google/callback
   * Handle Google OAuth callback
   */
  fastify.get('/api/auth/google/callback', async (request: FastifyRequest, reply: FastifyReply) => {
    const { code, error } = request.query as { code?: string; error?: string };

    if (error) {
      return reply.redirect(`${FRONTEND_URL}/auth?error=${encodeURIComponent(error)}`);
    }

    if (!code) {
      return reply.redirect(`${FRONTEND_URL}/auth?error=no_code`);
    }

    try {
      // Exchange code for tokens
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          code,
          grant_type: 'authorization_code',
          redirect_uri: GOOGLE_CALLBACK_URL,
        }),
      });

      if (!tokenResponse.ok) {
        throw new Error('Failed to exchange code for tokens');
      }

      const tokens = (await tokenResponse.json()) as GoogleTokenResponse;

      // Get user info
      const userResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });

      if (!userResponse.ok) {
        throw new Error('Failed to get user info');
      }

      const googleUser = (await userResponse.json()) as GoogleUserInfo;

      // Create or find user
      const { user, token, isNewUser } = await findOrCreateOAuthUser(
        fastify,
        'google',
        googleUser.id,
        googleUser.email,
        googleUser.given_name || googleUser.name || 'User',
        googleUser.picture
      );

      // Redirect to frontend with token
      const params = new URLSearchParams({
        token,
        user: JSON.stringify(user),
        new: isNewUser ? 'true' : 'false',
      });

      return reply.redirect(`${FRONTEND_URL}/auth/callback?${params}`);
    } catch (error) {
      console.error('Google OAuth error:', error);
      return reply.redirect(`${FRONTEND_URL}/auth?error=oauth_failed`);
    }
  });

  // ============ GITHUB OAUTH ============

  /**
   * GET /api/auth/github
   * Redirect to GitHub OAuth consent screen
   */
  fastify.get('/api/auth/github', async (_request: FastifyRequest, reply: FastifyReply) => {
    if (!GITHUB_CLIENT_ID) {
      return reply.status(500).send({
        success: false,
        error: { code: 'OAUTH_NOT_CONFIGURED', message: 'GitHub OAuth is not configured' },
      });
    }

    const params = new URLSearchParams({
      client_id: GITHUB_CLIENT_ID,
      redirect_uri: GITHUB_CALLBACK_URL,
      scope: 'user:email read:user',
    });

    return reply.redirect(`https://github.com/login/oauth/authorize?${params}`);
  });

  /**
   * GET /api/auth/github/callback
   * Handle GitHub OAuth callback
   */
  fastify.get('/api/auth/github/callback', async (request: FastifyRequest, reply: FastifyReply) => {
    const { code, error } = request.query as { code?: string; error?: string };

    if (error) {
      return reply.redirect(`${FRONTEND_URL}/auth?error=${encodeURIComponent(error)}`);
    }

    if (!code) {
      return reply.redirect(`${FRONTEND_URL}/auth?error=no_code`);
    }

    try {
      // Exchange code for tokens
      const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          client_id: GITHUB_CLIENT_ID,
          client_secret: GITHUB_CLIENT_SECRET,
          code,
          redirect_uri: GITHUB_CALLBACK_URL,
        }),
      });

      if (!tokenResponse.ok) {
        throw new Error('Failed to exchange code for tokens');
      }

      const tokens = (await tokenResponse.json()) as GitHubTokenResponse;

      if (!tokens.access_token) {
        throw new Error('No access token received');
      }

      // Get user info
      const userResponse = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokens.access_token}`,
          Accept: 'application/vnd.github.v3+json',
        },
      });

      if (!userResponse.ok) {
        throw new Error('Failed to get user info');
      }

      const githubUser = (await userResponse.json()) as GitHubUser;

      // Get user email if not public
      let email = githubUser.email;
      if (!email) {
        const emailResponse = await fetch('https://api.github.com/user/emails', {
          headers: {
            Authorization: `Bearer ${tokens.access_token}`,
            Accept: 'application/vnd.github.v3+json',
          },
        });

        if (emailResponse.ok) {
          const emails = (await emailResponse.json()) as GitHubEmail[];
          const primaryEmail = emails.find((e) => e.primary && e.verified);
          email = primaryEmail?.email || emails[0]?.email || `${githubUser.id}@github.local`;
        } else {
          email = `${githubUser.id}@github.local`;
        }
      }

      // Create or find user
      const { user, token, isNewUser } = await findOrCreateOAuthUser(
        fastify,
        'github',
        String(githubUser.id),
        email,
        githubUser.login,
        githubUser.avatar_url
      );

      // Redirect to frontend with token
      const params = new URLSearchParams({
        token,
        user: JSON.stringify(user),
        new: isNewUser ? 'true' : 'false',
      });

      return reply.redirect(`${FRONTEND_URL}/auth/callback?${params}`);
    } catch (error) {
      console.error('GitHub OAuth error:', error);
      return reply.redirect(`${FRONTEND_URL}/auth?error=oauth_failed`);
    }
  });

  // ============ CAPABILITY PROBE ============

  /**
   * GET /api/auth/providers
   * Tells the frontend which social logins are actually usable, so a button is
   * never offered for a provider that will fail. A provider needs BOTH halves
   * of its credential pair — a secret without a client id cannot authenticate.
   *
   * Public + credential-free by design: it reports only booleans, never the
   * ids or secrets themselves.
   */
  fastify.get('/api/auth/providers', async (_request: FastifyRequest, reply: FastifyReply) => {
    return reply.send({
      success: true,
      data: {
        google: Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET),
        github: Boolean(GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET),
      },
    });
  });
}

export default oauthRoutes;
