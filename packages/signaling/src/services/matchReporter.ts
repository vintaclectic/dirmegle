/**
 * Match reporter — signaling's one-way bridge into durable storage.
 *
 * Signaling is intentionally Redis-only and deletes rooms when a match ends, so
 * without this module the `matches` table stays empty forever. That table is
 * what referral qualification, the live "in match" counter, and every growth
 * number are computed from — so this file is the difference between a viral
 * loop that can pay out and one that silently cannot.
 *
 * THE OPERATING RULE: reporting is best-effort and must NEVER affect the match.
 * A user's call does not get worse because an analytics write timed out. Every
 * call here is fire-and-forget with a short timeout, failures are logged and
 * swallowed, and nothing in the realtime path ever awaits a result it needs.
 */

import type { Room } from '../types.js';

const API_BASE = process.env.API_INTERNAL_URL || 'http://127.0.0.1:4500';
const INTERNAL_TOKEN = process.env.INTERNAL_API_TOKEN || '';

/** Hard ceiling so a hung API can never pile up sockets on the signaling box. */
const REPORT_TIMEOUT_MS = 2500;

let warnedMissingToken = false;

function participantIds(room: Room): string[] {
  return Array.from(room.participants.values()).map((p) => p.odificuserId);
}

async function post(path: string, body: unknown): Promise<void> {
  if (!INTERNAL_TOKEN) {
    // Warn once, not per match — a missing token would otherwise flood logs on
    // a busy node and bury real errors.
    if (!warnedMissingToken) {
      warnedMissingToken = true;
      console.warn(
        '[matchReporter] INTERNAL_API_TOKEN unset — matches will not be persisted, ' +
          'which disables referral qualification and every growth metric.'
      );
    }
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REPORT_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-internal-token': INTERNAL_TOKEN,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error(`[matchReporter] ${path} -> ${res.status}`);
    }
  } catch (err) {
    console.error(`[matchReporter] ${path} failed:`, (err as Error).message);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Report that a match went live. Fire-and-forget by design: the caller is in
 * the hot path of connecting two people and must not wait on us.
 */
export function reportMatchStarted(room: Room): void {
  void post('/internal/matches/started', {
    matchId: room.id,
    mode: room.mode,
    participants: participantIds(room),
    startedAt: (room.startedAt ?? new Date()).toISOString(),
  });
}

/**
 * Report that a match ended.
 *
 * Participants are captured from the room BEFORE teardown by the caller, since
 * `endMatch`/`removeParticipant` clear the map — reading it afterwards would
 * report an empty participant list and quietly break referral qualification,
 * which is exactly the class of bug this module exists to fix.
 */
export function reportMatchEnded(input: {
  matchId: string;
  mode: string;
  participants: string[];
  startedAt?: Date | null;
}): void {
  // A match nobody was in is not worth a row, and would pollute match counts.
  if (!input.participants.length) return;

  void post('/internal/matches/ended', {
    matchId: input.matchId,
    mode: input.mode,
    participants: input.participants,
    startedAt: input.startedAt ? new Date(input.startedAt).toISOString() : null,
    endedAt: new Date().toISOString(),
  });
}
