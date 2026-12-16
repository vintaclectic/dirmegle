/**
 * Signaling's view of blocks, suspensions and reports. The API owns the data.
 * Unlike matchReporter this is NOT best-effort: if we cannot check someone, we
 * do not put them on camera with a stranger.
 */
import { redis } from './redis.js';

const API_BASE = process.env.API_INTERNAL_URL || 'http://127.0.0.1:4500';
const PARTNER_TTL = 30 * 60;
const partnerKey = (id: string) => `dirmegle:partners:${id}`;

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'x-internal-token': process.env.INTERNAL_API_TOKEN || '',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) throw new Error(`${path.split('/').slice(0, 3).join('/')} -> ${res.status}`);
  return (await res.json()) as T;
}

export interface SafetyStatus {
  exists: boolean;
  suspendedUntil: string | null;
  permanent: boolean;
  blocked: string[];
}

export const getSafety = (userId: string) =>
  call<SafetyStatus>(`/internal/safety/${encodeURIComponent(userId)}`);

export const sendReport = (report: {
  reporterId: string; reportedId: string; matchId: string | null;
  reason: string; details?: string; block: boolean;
}) => call<{ status: 'recorded' | 'duplicate' | 'limited' | 'unknown_user'; suspended: boolean }>(
  '/internal/safety/report', report
);

export function suspensionMessage(s: SafetyStatus): string {
  return s.permanent
    ? 'This account is banned for breaking the community guidelines.'
    : `This account is paused until ${s.suspendedUntil} UTC while reports about it are reviewed.`;
}

/** Remember who met whom, so someone can still be reported after they leave. */
export async function rememberPartners(matchId: string, ids: string[]): Promise<void> {
  const multi = redis.multi();
  for (const id of ids) {
    for (const other of ids) if (other !== id) multi.hset(partnerKey(id), other, matchId);
    multi.expire(partnerKey(id), PARTNER_TTL);
  }
  await multi.exec();
}

/** The match these two shared in the last 30 minutes, or null. */
export const sharedMatch = (a: string, b: string): Promise<string | null> => redis.hget(partnerKey(a), b);
