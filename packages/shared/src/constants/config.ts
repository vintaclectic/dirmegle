export const CONFIG = {
  // Server Ports
  API_PORT: 4500,
  SIGNALING_PORT: 4501,
  FRONTEND_PORT: 4502,
  BULLMQ_BOARD_PORT: 4503,

  // Redis
  REDIS_HOST: process.env.REDIS_HOST || 'localhost',
  REDIS_PORT: parseInt(process.env.REDIS_PORT || '6379', 10),

  // WebRTC
  STUN_SERVERS: [
    'stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302',
    'stun:stun2.l.google.com:19302',
  ],

  // Matchmaking
  MATCHMAKING_TIMEOUT_MS: 60000,
  MATCH_READY_TIMEOUT_MS: 15000,
  MIN_MATCH_DURATION_FOR_XP_MS: 30000,

  // Rate Limits
  MAX_SKIPS_PER_HOUR: 20,
  MAX_REPORTS_PER_DAY: 10,
  MIN_TIME_BETWEEN_MATCHES_MS: 2000,

  // Match Sizes
  MATCH_SIZES: {
    solo: { min: 2, max: 2 },
    duo: { min: 4, max: 4 },
    trio: { min: 6, max: 6 },
    party: { min: 8, max: 12 },
    arena: { min: 2, max: 50 },
    topic: { min: 2, max: 8 },
  } as const,

  // XP Per Minute Base Rate
  XP_PER_MINUTE: 10,
  MAX_XP_PER_MATCH: 500,
} as const;

export type MatchSizeKey = keyof typeof CONFIG.MATCH_SIZES;
