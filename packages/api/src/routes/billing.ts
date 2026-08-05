/**
 * Billing routes — checkout, portal, webhook, status.
 *
 * The webhook is registered inside its own Fastify scope with a RAW body
 * parser. Stripe signs the exact bytes it sent, so the default JSON parser
 * (which re-serializes) would break every signature check. Scoping the parser
 * keeps the rest of the API on normal JSON parsing.
 */

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { verifyJWT, type JWTPayload } from '../middleware/auth.js';
import {
  createCheckoutSession,
  createPortalSession,
  handleWebhook,
  isBillingEnabled,
  billingStatus,
} from '../services/billing.js';
import { getDatabase } from '../db/index.js';

const FRONTEND_URL =
  process.env.FRONTEND_URL || 'https://dirmegle.com';

const checkoutSchema = z.object({
  interval: z.enum(['monthly', 'yearly']).default('monthly'),
});

/** Look up an email for the Stripe customer; optional, so failure is non-fatal. */
function emailFor(userId: string): string | null {
  try {
    const row = getDatabase()
      .prepare('SELECT email FROM users WHERE id = ?')
      .get(userId) as { email?: string } | undefined;
    return row?.email ?? null;
  } catch {
    return null;
  }
}

export async function billingRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /api/billing/status
   * Public: tells the pricing page whether checkout can actually run, so the
   * UI can show an honest "coming soon" instead of a button that 500s.
   */
  fastify.get('/api/billing/status', async (_request, reply) => {
    return reply.send(billingStatus());
  });

  /**
   * POST /api/billing/checkout
   * Returns a Stripe Checkout URL for the one paid plan.
   */
  fastify.post('/api/billing/checkout', { preHandler: [verifyJWT] }, async (request, reply) => {
    if (!isBillingEnabled()) {
      return reply.code(503).send({
        error: 'billing_unavailable',
        message: 'Checkout is not configured yet.',
      });
    }

    const parsed = checkoutSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', details: parsed.error.issues });
    }

    const payload = request.user as JWTPayload;

    try {
      const session = await createCheckoutSession({
        userId: payload.userId,
        email: emailFor(payload.userId),
        interval: parsed.data.interval,
        successUrl: `${FRONTEND_URL}/?billing=success`,
        cancelUrl: `${FRONTEND_URL}/?billing=cancelled`,
      });
      return reply.send(session);
    } catch (err) {
      request.log.error({ err }, 'checkout session failed');
      return reply.code(502).send({
        error: 'checkout_failed',
        message: 'Could not start checkout. Please try again.',
      });
    }
  });

  /**
   * POST /api/billing/portal
   * Manage or cancel. Always available to anyone with a billing account.
   */
  fastify.post('/api/billing/portal', { preHandler: [verifyJWT] }, async (request, reply) => {
    const payload = request.user as JWTPayload;
    try {
      const session = await createPortalSession(payload.userId, `${FRONTEND_URL}/`);
      return reply.send(session);
    } catch (err) {
      request.log.error({ err }, 'portal session failed');
      return reply.code(400).send({
        error: 'no_billing_account',
        message: 'No billing account found for this user.',
      });
    }
  });

  /**
   * POST /api/billing/webhook
   *
   * Isolated scope + raw body parser so the signature check sees Stripe's
   * exact bytes. No auth: the signature IS the authentication.
   */
  await fastify.register(async (scoped) => {
    scoped.addContentTypeParser(
      'application/json',
      { parseAs: 'buffer' },
      (_req, body, done) => done(null, body)
    );

    scoped.post('/api/billing/webhook', async (request, reply) => {
      const signature = request.headers['stripe-signature'];
      if (typeof signature !== 'string') {
        return reply.code(400).send({ error: 'missing_signature' });
      }

      try {
        const result = await handleWebhook(request.body as Buffer, signature);
        return reply.send(result);
      } catch (err) {
        // A bad signature is the expected shape of an attack; log it and
        // return 400 so Stripe stops retrying a forged event.
        request.log.warn({ err }, 'stripe webhook rejected');
        return reply.code(400).send({ error: 'invalid_webhook' });
      }
    });
  });
}

export default billingRoutes;
