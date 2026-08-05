/**
 * Billing — Stripe checkout, portal, and webhook reconciliation.
 *
 * THE VINTA WAY: one price, no tier gates. $7.77/mo or $70/yr buys everything.
 * There is exactly one paid plan (`PAID_PLAN`), so this module never has to
 * map a price to a tier — it only has to answer "is this person paid up?".
 *
 * Design rules that keep money correct:
 *   - The WEBHOOK is the source of truth, never the checkout redirect. A user
 *     who closes the tab before returning still gets access; a user who forges
 *     a `?success=1` return gets nothing.
 *   - Every webhook handler is idempotent. Stripe retries, and a retry must
 *     never double-grant or corrupt a row.
 *   - Signature verification is MANDATORY and uses the raw body. A webhook
 *     endpoint that trusts unsigned JSON is a "give me free access" endpoint.
 *   - If Stripe is not configured, every entrypoint fails loudly and closed
 *     rather than pretending to sell something.
 */

import Stripe from 'stripe';
import { PAID_PLAN, PLANS } from '@dirmegle/shared';
import { upsertSubscription, getSubscription } from './entitlements.js';
import { getDatabase } from '../db/index.js';

const SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const PRICE_MONTHLY = process.env.STRIPE_PRICE_MONTHLY || '';
const PRICE_YEARLY = process.env.STRIPE_PRICE_YEARLY || '';

/** Billing is live only when a key AND at least one price exist. */
export function isBillingEnabled(): boolean {
  return Boolean(SECRET_KEY && (PRICE_MONTHLY || PRICE_YEARLY));
}

/** `test` vs `live` — surfaced in status so nobody ships test keys by accident. */
export function billingMode(): 'test' | 'live' | 'off' {
  if (!SECRET_KEY) return 'off';
  return SECRET_KEY.startsWith('sk_live_') ? 'live' : 'test';
}

let client: Stripe | null = null;

function stripe(): Stripe {
  if (!SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is not set — billing is disabled');
  }
  if (!client) {
    client = new Stripe(SECRET_KEY, {
      // Pinned deliberately: an unpinned version means Stripe can change the
      // shape of a webhook payload under us during a normal deploy.
      apiVersion: '2025-10-29.clover' as Stripe.LatestApiVersion,
      typescript: true,
      maxNetworkRetries: 2,
    });
  }
  return client;
}

export type BillingInterval = 'monthly' | 'yearly';

function priceIdFor(interval: BillingInterval): string {
  const id = interval === 'yearly' ? PRICE_YEARLY : PRICE_MONTHLY;
  if (!id) {
    throw new Error(
      `No Stripe price configured for ${interval} — set STRIPE_PRICE_${interval.toUpperCase()}`
    );
  }
  return id;
}

/**
 * Find or create the Stripe customer for a user.
 *
 * The id is cached on the subscriptions row so a returning user reuses their
 * customer (and therefore their saved cards and billing history) instead of
 * accumulating a new customer object per checkout.
 */
export async function ensureCustomer(
  userId: string,
  email?: string | null
): Promise<string> {
  const existing = getSubscription(userId);
  if (existing?.provider_customer_id) return existing.provider_customer_id;

  const customer = await stripe().customers.create({
    email: email || undefined,
    // Metadata is how the webhook maps Stripe -> our user when the event
    // doesn't carry client_reference_id (subscription.updated/deleted).
    metadata: { dirmegle_user_id: userId },
  });

  upsertSubscription({
    userId,
    plan: 'free',
    status: existing?.status ?? 'none',
    provider: 'stripe',
    providerCustomerId: customer.id,
  });

  return customer.id;
}

export interface CheckoutInput {
  userId: string;
  email?: string | null;
  interval: BillingInterval;
  successUrl: string;
  cancelUrl: string;
}

/** Create a Checkout Session. Returns the URL the client should send them to. */
export async function createCheckoutSession(input: CheckoutInput): Promise<{
  url: string;
  sessionId: string;
}> {
  const customerId = await ensureCustomer(input.userId, input.email);

  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: [{ price: priceIdFor(input.interval), quantity: 1 }],
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    // Both of these are belt-and-braces for webhook attribution.
    client_reference_id: input.userId,
    subscription_data: {
      metadata: { dirmegle_user_id: input.userId },
    },
    allow_promotion_codes: true,
  });

  if (!session.url) {
    throw new Error('Stripe returned a session without a URL');
  }
  return { url: session.url, sessionId: session.id };
}

/**
 * Billing portal — where a user updates a card or cancels.
 *
 * Cancelling must be as easy as subscribing. A product that makes you email
 * support to cancel earns the resentment it gets, and resentment is the one
 * metric the Retention Doctrine says to cut revenue over.
 */
export async function createPortalSession(
  userId: string,
  returnUrl: string
): Promise<{ url: string }> {
  const sub = getSubscription(userId);
  if (!sub?.provider_customer_id) {
    throw new Error('No billing account for this user');
  }

  const session = await stripe().billingPortal.sessions.create({
    customer: sub.provider_customer_id,
    return_url: returnUrl,
  });

  return { url: session.url };
}

/**
 * Map a Stripe subscription status to whether it should grant access.
 *
 * `past_due` intentionally KEEPS access: a card that failed on renewal is
 * usually a expired card, not a churned user. Stripe retries for days; yanking
 * the product mid-retry turns a fixable payment into a cancellation.
 */
function planForStatus(status: string): typeof PAID_PLAN | 'free' {
  switch (status) {
    case 'active':
    case 'trialing':
    case 'past_due':
      return PAID_PLAN;
    default:
      return 'free';
  }
}

/** Resolve our user id from a Stripe subscription object. */
function userIdFromSubscription(sub: Stripe.Subscription): string | null {
  const fromMeta = sub.metadata?.dirmegle_user_id;
  if (fromMeta) return fromMeta;

  // Fall back to the customer id we stored at checkout time.
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;
  if (!customerId) return null;

  const db = getDatabase();
  const row = db
    .prepare('SELECT user_id FROM subscriptions WHERE provider_customer_id = ?')
    .get(customerId) as { user_id: string } | undefined;

  return row?.user_id ?? null;
}

/** Period end as ISO, tolerating Stripe's seconds-epoch across API versions. */
function periodEndIso(sub: Stripe.Subscription): string | null {
  const raw =
    (sub as unknown as { current_period_end?: number }).current_period_end ??
    sub.items?.data?.[0]?.current_period_end;
  return typeof raw === 'number' ? new Date(raw * 1000).toISOString() : null;
}

function intervalOf(sub: Stripe.Subscription): BillingInterval {
  const recurring = sub.items?.data?.[0]?.price?.recurring;
  return recurring?.interval === 'year' ? 'yearly' : 'monthly';
}

/** Write a Stripe subscription into our table. Idempotent by user_id. */
function reconcileSubscription(sub: Stripe.Subscription): void {
  const userId = userIdFromSubscription(sub);
  if (!userId) return; // Not ours — ignore rather than guess.

  upsertSubscription({
    userId,
    plan: planForStatus(sub.status),
    status: sub.status,
    interval: intervalOf(sub),
    provider: 'stripe',
    providerCustomerId:
      typeof sub.customer === 'string' ? sub.customer : (sub.customer?.id ?? null),
    providerSubscriptionId: sub.id,
    currentPeriodEnd: periodEndIso(sub),
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
  });
}

export interface WebhookResult {
  received: true;
  type: string;
  handled: boolean;
}

/**
 * Verify and process a Stripe webhook.
 *
 * `rawBody` MUST be the exact bytes Stripe sent — a re-serialized JSON object
 * will not match the signature. The route registers a raw body parser for
 * exactly this path to guarantee that.
 */
export async function handleWebhook(
  rawBody: Buffer | string,
  signature: string
): Promise<WebhookResult> {
  if (!WEBHOOK_SECRET) {
    throw new Error('STRIPE_WEBHOOK_SECRET is not set — refusing to trust webhook');
  }

  const event = stripe().webhooks.constructEvent(rawBody, signature, WEBHOOK_SECRET);
  let handled = true;

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const subId =
        typeof session.subscription === 'string'
          ? session.subscription
          : session.subscription?.id;

      // Re-fetch rather than trusting the thin session object: the session
      // does not carry status or period end, and those are what gate access.
      if (subId) {
        const sub = await stripe().subscriptions.retrieve(subId);
        if (!sub.metadata?.dirmegle_user_id && session.client_reference_id) {
          sub.metadata = {
            ...sub.metadata,
            dirmegle_user_id: session.client_reference_id,
          };
        }
        reconcileSubscription(sub);
      }
      break;
    }

    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      reconcileSubscription(event.data.object as Stripe.Subscription);
      break;
    }

    case 'invoice.payment_succeeded':
    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const subId = (invoice as unknown as { subscription?: string | { id: string } })
        .subscription;
      const id = typeof subId === 'string' ? subId : subId?.id;
      if (id) {
        reconcileSubscription(await stripe().subscriptions.retrieve(id));
      }
      break;
    }

    default:
      handled = false;
  }

  return { received: true, type: event.type, handled };
}

/** Public billing status for the pricing surface. */
export function billingStatus() {
  return {
    enabled: isBillingEnabled(),
    mode: billingMode(),
    plan: PLANS[PAID_PLAN],
    intervals: {
      monthly: Boolean(PRICE_MONTHLY),
      yearly: Boolean(PRICE_YEARLY),
    },
  };
}
