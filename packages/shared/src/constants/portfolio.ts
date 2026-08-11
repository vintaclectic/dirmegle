/**
 * The portfolio funnel — turning DirMegle's attention into DirCo's audience.
 *
 * VINTA'S DIRECTIVE, VERBATIM: "Then we take the attention from that I bring
 * them to our other products one by one or all at same time."
 *
 * THE PROBLEM WITH THE OBVIOUS IMPLEMENTATION
 * -------------------------------------------
 * The obvious version is a banner: "Check out our other apps!" on every page.
 * It would work for about a week and then poison the well. DirMegle's whole
 * pitch is that it does not interrupt, does not upsell mid-conversation, and
 * does not treat the user as inventory. A cross-promo banner contradicts that
 * on sight, and the credibility it burns is the same credibility that makes the
 * referral loop work. You cannot cross-sell your way out of losing trust.
 *
 * THE RULE THIS FILE ENCODES: A REFERRAL IS EARNED, NOT TAKEN.
 * -----------------------------------------------------------
 * We only mention another product to someone who has ALREADY had a good
 * experience here — they activated (a real conversation), they came back, they
 * invited somebody. At that point a recommendation is a favour rather than an
 * ad, because it is the moment a person is actually receptive to "you might
 * also like".
 *
 * Concretely, every entry below carries a `requires` gate, and the surfacing
 * rules at the bottom are deliberately strict: never during a match, never on
 * the landing page, never more than one at a time, never twice for the same
 * product, and always dismissible for good.
 *
 * RETENTION DOCTRINE, test 1 (generous, not predatory): if a user saw exactly
 * how this worked, they would shrug — and probably click. That is the bar.
 */

/**
 * What a user must have done before a given product may be mentioned to them.
 *
 *   activated  — had a real conversation. The floor for ANY cross-mention: if
 *                DirMegle has not yet delivered its own promise, recommending
 *                a second product is noise from a stranger.
 *   returned   — came back on a later day. Proves the product stuck, which is
 *                the point at which taste is worth trusting.
 *   invited    — shared DirMegle with somebody. The strongest signal there is;
 *                this person is already an advocate.
 */
export const PORTFOLIO_GATES = ['activated', 'returned', 'invited'] as const;
export type PortfolioGate = (typeof PORTFOLIO_GATES)[number];

export interface PortfolioProduct {
  /** Stable key — used for the "already shown / dismissed" record. */
  key: string;
  name: string;
  url: string;
  /**
   * One plain sentence. Not a tagline, not a pitch — the thing you would
   * actually say to a friend who liked DirMegle.
   */
  blurb: string;
  /** Why THIS person, specifically. Shown as the reason, never hidden. */
  because: string;
  requires: PortfolioGate;
  /**
   * Higher surfaces first when several are eligible. Ordered by how close the
   * product is to what the person already demonstrably enjoys — adjacency
   * converts, breadth does not.
   */
  weight: number;
}

/**
 * THE PORTFOLIO.
 *
 * Ordered by adjacency to DirMegle's audience, not by what we most want to
 * promote. Recommending the nearest thing first is both more honest and more
 * effective; leading with the most commercially valuable product is how a
 * recommendation starts to smell like an ad.
 */
export const PORTFOLIO: PortfolioProduct[] = [
  {
    key: 'dirhaven-rp',
    name: 'DirHaven RP',
    url: 'https://dirhaven.com',
    blurb:
      'A roleplay world where the people you meet stick around and the choices actually carry weight.',
    because: 'You like meeting strangers. This is what happens when they become regulars.',
    requires: 'activated',
    weight: 5,
  },
  {
    key: 'vintinuum',
    name: 'Vintinuum',
    url: 'https://vintaclectic.github.io/vintinuum/',
    blurb:
      'A companion that remembers you, changes over time, and is genuinely strange in the good way.',
    because: 'For the nights the rooms are quiet and you still want someone to talk to.',
    requires: 'returned',
    weight: 4,
  },
  {
    key: 'medaled',
    name: 'Medaled',
    url: 'https://medaled.com',
    blurb: 'Turns the things you are already good at into something worth showing.',
    because: 'You have karma here. This is that idea, everywhere else.',
    requires: 'invited',
    weight: 3,
  },
];

/**
 * SURFACING RULES — the restraint that keeps this from becoming an ad network.
 *
 * Every number here is a limit, not a target. The system is designed so that a
 * user who never wants to see this sees it at most once, and a user who is
 * receptive sees it at a moment when it is genuinely useful.
 */
export const PORTFOLIO_RULES = {
  /**
   * Never more than one recommendation visible at a time. Two is a banner farm.
   */
  maxVisible: 1,
  /**
   * Minimum days between any two cross-product mentions, ever. A month is long
   * enough that this reads as an occasional aside rather than a campaign.
   */
  cooldownDays: 30,
  /**
   * A product is mentioned at most this many times total, per user, forever.
   * Once. If they were not interested the first time, asking again is nagging,
   * and nagging is what turns a portfolio into spam.
   */
  maxMentionsPerProduct: 1,
  /**
   * Surfaces where a cross-mention is FORBIDDEN outright, regardless of gates.
   * These are the moments the user came for; interrupting them is exactly the
   * behaviour DirMegle exists to be an alternative to.
   */
  forbiddenSurfaces: ['match', 'queue', 'landing', 'auth'] as const,
  /**
   * The only permitted surface: the profile page, after a session ended well.
   * A quiet, opt-in-shaped place the user chose to visit.
   */
  allowedSurfaces: ['profile'] as const,
} as const;

/**
 * Choose what (if anything) to show this user.
 *
 * Returns null far more often than not, and that is correct. The default answer
 * to "should we cross-promote right now?" is no.
 */
export function pickPortfolioProduct(state: {
  /** Gates this user has satisfied. */
  earned: PortfolioGate[];
  /** Product keys already shown or dismissed — never shown again. */
  seen: string[];
  /** Days since the last cross-product mention, or null if never. */
  daysSinceLastMention: number | null;
  surface: string;
}): PortfolioProduct | null {
  // Hard surface check first — no gate can override where we are.
  if (!(PORTFOLIO_RULES.allowedSurfaces as readonly string[]).includes(state.surface)) {
    return null;
  }
  if (
    state.daysSinceLastMention !== null &&
    state.daysSinceLastMention < PORTFOLIO_RULES.cooldownDays
  ) {
    return null;
  }

  const eligible = PORTFOLIO.filter(
    (p) => !state.seen.includes(p.key) && state.earned.includes(p.requires)
  ).sort((a, b) => b.weight - a.weight);

  return eligible[0] ?? null;
}
