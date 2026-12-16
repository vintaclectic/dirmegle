import type { FastifyReply, FastifyRequest } from 'fastify';
import { timingSafeEqual } from 'node:crypto';

/** Constant-time header check that fails closed when the env secret is unset. */
export function requireSecret(
  request: FastifyRequest,
  reply: FastifyReply,
  header: string,
  envName: string
): boolean {
  const expected = Buffer.from(process.env[envName] || '');
  const raw = request.headers[header];
  const provided = Buffer.from(typeof raw === 'string' ? raw : '');
  if (expected.length && provided.length === expected.length && timingSafeEqual(provided, expected)) return true;
  reply.code(401).send({ error: 'unauthorized' });
  return false;
}
