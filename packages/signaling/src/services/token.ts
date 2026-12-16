import { createHmac, timingSafeEqual } from 'node:crypto';

/** Same dev-only fallback as the API; env.ts refuses to start production without a real one. */
const secret = () => process.env.JWT_SECRET || 'dirmegle-dev-secret-change-in-production';

/** Verify an HS256 token issued by the API. Returns its payload, or null. */
export function verifyToken(token: unknown, now = Date.now()): Record<string, any> | null {
  if (typeof token !== 'string') return null;
  const [head, body, sig, extra] = token.split('.');
  if (!head || !body || !sig || extra !== undefined) return null;
  try {
    if (JSON.parse(Buffer.from(head, 'base64url').toString()).alg !== 'HS256') return null;
    const expected = createHmac('sha256', secret()).update(`${head}.${body}`).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now) return null;
    return payload;
  } catch {
    return null;
  }
}
