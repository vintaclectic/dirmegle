/**
 * /internal/safety/*    signaling only (INTERNAL_API_TOKEN)
 * /api/moderation/*     owner only (OWNER_API_TOKEN)
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireSecret } from '../middleware/service-auth.js';
import { REPORT_REASONS, fileReport, listBanned, listReports, moderate, safetyStatus } from '../services/safety.js';

const reportSchema = z.object({
  reporterId: z.string().min(1).max(64),
  reportedId: z.string().min(1).max(64),
  matchId: z.string().max(64).nullable(),
  reason: z.enum(REPORT_REASONS),
  details: z.string().max(500).optional(),
  block: z.boolean(),
});
const actionSchema = z.object({
  userId: z.string().min(1).max(64),
  action: z.enum(['clear', 'week', 'ban']),
});

const INTERNAL = { config: { rateLimit: { max: 6000, timeWindow: '1 minute' } } };
const OWNER = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } };

export async function safetyRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/internal/safety/:userId', INTERNAL, async (request, reply) => {
    if (!requireSecret(request, reply, 'x-internal-token', 'INTERNAL_API_TOKEN')) return reply;
    return safetyStatus((request.params as { userId: string }).userId);
  });

  fastify.post('/internal/safety/report', INTERNAL, async (request, reply) => {
    if (!requireSecret(request, reply, 'x-internal-token', 'INTERNAL_API_TOKEN')) return reply;
    const parsed = reportSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_payload' });
    return fileReport(parsed.data);
  });

  fastify.get('/api/moderation', OWNER, async (request, reply) => {
    if (!requireSecret(request, reply, 'x-owner-token', 'OWNER_API_TOKEN')) return reply;
    return reply.header('Cache-Control', 'no-store').send({ pending: listReports(), suspended: listBanned() });
  });

  fastify.post('/api/moderation/action', OWNER, async (request, reply) => {
    if (!requireSecret(request, reply, 'x-owner-token', 'OWNER_API_TOKEN')) return reply;
    const parsed = actionSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_payload' });
    if (!moderate(parsed.data.userId, parsed.data.action)) return reply.code(404).send({ error: 'unknown_user' });
    return { ok: true };
  });
}

export default safetyRoutes;
