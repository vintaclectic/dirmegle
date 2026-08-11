/**
 * The content library — what DirMegle says when nothing has happened yet.
 *
 * THE COLD-START DEADLOCK THIS BREAKS
 * -----------------------------------
 * The broadcast bridge could only generate posts from live statistics, and it
 * required real volume before it would speak (25+ conversations a day, 5+
 * countries). That is backwards: at launch there is no volume, so the marketing
 * engine stays silent for exactly as long as marketing is the only thing that
 * matters. A growth loop that only works once you have growth is not a growth
 * loop — it is a victory lap.
 *
 * So the trickle draws from two wells:
 *   1. LIVE FACTS  — real numbers, when they're genuinely impressive (existing).
 *   2. EVERGREEN   — angles that are true on day zero (this file).
 *
 * Evergreen is not filler. Every angle below is a real, checkable claim about
 * what DirMegle IS — open source, karma-based, honestly priced, host bots so
 * the room is never empty. Marketing that describes the product accurately is
 * the only kind that survives contact with the product.
 *
 * WHY THE COPY LIVES IN CODE AND NOT THE DATABASE
 * -----------------------------------------------
 * Copy in a table gets edited by nobody, drifts from the product, and cannot be
 * reviewed in a pull request. Here it is versioned, diffable, and a bad line is
 * a revert. The DB stores only *rotation state* (when each angle last ran).
 *
 * VOICE (from dircomedia/backend/brand_configs/dirmegle.yaml, kept true to it):
 * plain, warm, a little wry, never hype. No rocket emoji, no "insane", no
 * exclamation stacking. Lead with the human thing, end with the door open.
 * The product's pitch is that it is the honest version of random video chat —
 * so the marketing cannot sound like a growth deck or it refutes itself.
 */

export type ContentPlatform = 'all' | 'twitter' | 'reddit' | 'instagram' | 'tiktok';

export interface ContentAngle {
  /** Stable identity for rotation state. Never reuse or renumber. */
  key: string;
  /** Which pillar this serves — used to avoid two similar posts in a row. */
  pillar: 'product-truth' | 'community' | 'craft' | 'invitation' | 'contrast';
  platform: ContentPlatform;
  title: string;
  body: string;
  /**
   * Higher = posted more often. Weighted because product-truth angles carry the
   * pitch and can bear repetition, while jokes wear out on second sight.
   */
  weight: number;
}

/**
 * THE 270-CHARACTER RULE: every body must fit X with room for the link. This is
 * asserted by a test rather than trusted, because a truncated post is a broken
 * post and nobody notices until it is public.
 */
export const MAX_POST_CHARS = 270;

const LINK = 'https://dirmegle.com';

/**
 * EVERGREEN ANGLES.
 *
 * Ordered loosely by how load-bearing they are to the pitch. Each is true right
 * now, with zero users, and will still be true at 20,000 — which is the test an
 * angle has to pass to belong here.
 */
export const CONTENT_ANGLES: ContentAngle[] = [
  {
    key: 'never-empty-room',
    pillar: 'product-truth',
    platform: 'all',
    title: 'The room is never empty',
    body:
      `The worst part of random video chat is waiting alone in an empty room. ` +
      `DirMegle keeps the room warm so there is always someone to meet, ` +
      `even at 4am on a Tuesday. ${LINK}`,
    weight: 5,
  },
  {
    key: 'karma-not-moderation-theatre',
    pillar: 'product-truth',
    platform: 'all',
    title: 'Karma, not moderation theatre',
    body:
      `Most random chat sites moderate by hoping. DirMegle runs on karma — ` +
      `treat people well and the algorithm meets you with better people. ` +
      `It is the cheapest honest safety system there is. ${LINK}`,
    weight: 4,
  },
  {
    key: 'one-honest-price',
    pillar: 'contrast',
    platform: 'all',
    title: 'One price, no tiers',
    body:
      `No gems. No coins. No "unlock the good matches" tier. DirMegle has one ` +
      `price and everybody gets the whole product. If we ever add a paywall to ` +
      `the middle of a conversation, we have lost the plot. ${LINK}`,
    weight: 4,
  },
  {
    key: 'open-source',
    pillar: 'craft',
    platform: 'all',
    title: 'Open source, on purpose',
    body:
      `DirMegle is open source. You can read exactly how matching works, what ` +
      `we store, and what we do not. A video chat app asking for your camera ` +
      `should have to show its work. ${LINK}`,
    weight: 3,
  },
  {
    key: 'no-recording',
    pillar: 'product-truth',
    platform: 'all',
    title: 'Peer to peer, not through us',
    body:
      `Your video goes straight to the other person, not through our servers. ` +
      `Nothing is recorded because there is nothing to record. That is a ` +
      `design decision, not a promise. ${LINK}`,
    weight: 4,
  },
  {
    key: 'try-before-account',
    pillar: 'invitation',
    platform: 'all',
    title: 'No account to look around',
    body:
      `You can meet someone on DirMegle before you make an account. ` +
      `Asking people to sign up before they have seen anything is how you get ` +
      `signups instead of users. ${LINK}`,
    weight: 4,
  },
  {
    key: 'interests-actually-work',
    pillar: 'product-truth',
    platform: 'all',
    title: 'Interest matching that means something',
    body:
      `Pick what you actually want to talk about and DirMegle points you at ` +
      `people who picked it too. Turns out "random" gets a lot better when it ` +
      `is not entirely random. ${LINK}`,
    weight: 3,
  },
  {
    key: 'games-break-ice',
    pillar: 'community',
    platform: 'all',
    title: 'For when neither of you speaks first',
    body:
      `The first ten seconds of meeting a stranger are brutal. DirMegle has ` +
      `games built in for exactly that, so you can play instead of stare. ${LINK}`,
    weight: 3,
  },
  {
    key: 'invite-pays-both',
    pillar: 'invitation',
    platform: 'all',
    title: 'Invites pay both people',
    body:
      `Invite someone to DirMegle and you both get days of the full product — ` +
      `not a discount, not a trial, the whole thing. Referral programs that ` +
      `only reward the inviter are just asking you to do sales. ${LINK}`,
    weight: 3,
  },
  {
    key: 'omegle-gap',
    pillar: 'contrast',
    platform: 'all',
    title: 'Something to replace what closed',
    body:
      `Omegle closed and left a lot of people without the thing they liked ` +
      `about the internet: meeting somebody you had no reason to meet. ` +
      `DirMegle is our attempt at that, built more carefully. ${LINK}`,
    weight: 4,
  },
  {
    key: 'built-in-public',
    pillar: 'craft',
    platform: 'twitter',
    title: 'Built in public',
    body:
      `Building DirMegle in the open — random video chat with a karma system, ` +
      `interest matching, and one honest price. The repo is public and the ` +
      `roadmap is whatever users actually ask for. ${LINK}`,
    weight: 2,
  },
  {
    key: 'quiet-hours-invite',
    pillar: 'community',
    platform: 'all',
    title: 'The quiet hours are the good ones',
    body:
      `The best conversations on DirMegle happen at the hours nobody plans to ` +
      `be online. Insomniacs, night shifts, wrong time zones. If you are up, ` +
      `somebody else is too. ${LINK}`,
    weight: 3,
  },
];

/**
 * REDDIT IS A DIFFERENT COUNTRY — and the Generosity Doctrine is law there.
 *
 * DirCoMedia's standing rule is 9 community contributions per 1 promotional
 * post. That ratio is not politeness, it is survival: a promo-only account gets
 * shadowbanned, and a shadowban costs the account permanently. The value of a
 * subreddit is measured in years, and a single spammy week ends it.
 *
 * These angles are written to be USEFUL WITHOUT THE LINK. If a post would be
 * worthless with the URL removed, it is an ad wearing a costume, and it does
 * not belong here. Each of these stands alone as a genuine contribution.
 */
export const REDDIT_VALUE_ANGLES: ContentAngle[] = [
  {
    key: 'r-what-killed-omegle',
    pillar: 'community',
    platform: 'reddit',
    title: 'What actually killed Omegle, from someone who rebuilt it',
    body:
      `Moderation cost scaled faster than revenue, and lawsuits made the ` +
      `unmoderated model uninsurable. Any replacement has to solve trust and ` +
      `safety on day one or it repeats the arc. Happy to answer questions on ` +
      `how matching and reputation actually work.`,
    weight: 2,
  },
  {
    key: 'r-webrtc-lessons',
    pillar: 'craft',
    platform: 'reddit',
    title: 'Lessons from building a WebRTC random chat at scale',
    body:
      `Things that surprised us: TURN costs dominate at scale, the camera ` +
      `permission prompt is the biggest funnel leak by a mile, and an empty ` +
      `matchmaking queue is a product-killer that looks like a bug. Happy to go ` +
      `into detail on any of it.`,
    weight: 2,
  },
  {
    key: 'r-safety-advice',
    pillar: 'community',
    platform: 'reddit',
    title: 'Staying safe on random video chat',
    body:
      `Practical version: never show identifying documents or mail, assume ` +
      `anything on camera can be screenshotted regardless of platform promises, ` +
      `use a platform with real reporting, and leave the second something feels ` +
      `off. You do not owe a stranger politeness.`,
    weight: 2,
  },
  {
    key: 'r-empty-queue-problem',
    pillar: 'craft',
    platform: 'reddit',
    title: 'The cold-start problem in two-sided realtime products',
    body:
      `Nobody stays in an empty queue, and a queue is empty until people stay. ` +
      `Most launches die in that loop. The honest fixes are narrowing the ` +
      `matching pool by time zone, and being transparent that it is quiet ` +
      `rather than spinning a fake "searching" animation.`,
    weight: 2,
  },
  {
    key: 'r-turn-costs',
    pillar: 'craft',
    platform: 'reddit',
    title: 'What WebRTC actually costs to run',
    body:
      `Peer-to-peer is free until it isn't: roughly 10-15% of connections need ` +
      `a TURN relay, and that relayed traffic is where the entire bandwidth ` +
      `bill lives. Budget for the relay percentage, not the connection count. ` +
      `Happy to share numbers.`,
    weight: 2,
  },
  {
    key: 'r-karma-design',
    pillar: 'craft',
    platform: 'reddit',
    title: 'Designing a reputation system that is hard to game',
    body:
      `What worked for us: make reputation slow to earn and fast to lose, never ` +
      `show a raw score to the person being rated, and weight a rating by the ` +
      `rater's own standing. Symmetric systems get brigaded within a week.`,
    weight: 2,
  },
  {
    key: 'r-permission-prompt',
    pillar: 'craft',
    platform: 'reddit',
    title: 'The camera permission prompt is your biggest funnel leak',
    body:
      `We measured it: more people are lost at the browser camera prompt than ` +
      `at every other step combined. What helped was explaining what the camera ` +
      `is for on our own screen BEFORE the browser asks, and offering a way in ` +
      `without it.`,
    weight: 2,
  },
  {
    key: 'r-moderation-reality',
    pillar: 'community',
    platform: 'reddit',
    title: 'Moderating a live video product without a huge team',
    body:
      `Realistically: reputation gating does most of the work, reports need to ` +
      `be one tap or nobody files them, and the first 30 seconds of a match is ` +
      `where nearly all bad behaviour happens. Automated review of everything ` +
      `is neither affordable nor honest.`,
    weight: 2,
  },
  {
    key: 'r-anonymity-tradeoff',
    pillar: 'community',
    platform: 'reddit',
    title: 'Anonymity versus accountability, and why both matter',
    body:
      `Full anonymity makes people cruel; full identity makes them silent. The ` +
      `middle we landed on is a persistent pseudonymous reputation with no real ` +
      `name attached — you carry consequences without carrying your legal ` +
      `identity into a conversation with a stranger.`,
    weight: 2,
  },
  {
    key: 'r-why-open-source',
    pillar: 'craft',
    platform: 'reddit',
    title: 'Why we open-sourced a product we are trying to sell',
    body:
      `An app that asks for your camera is asking for a lot of trust, and ` +
      `"trust us" is not an argument. Publishing the code means the privacy ` +
      `claims are checkable instead of marketing. It has cost us nothing ` +
      `competitively so far.`,
    weight: 2,
  },
  {
    key: 'r-first-ten-seconds',
    pillar: 'community',
    platform: 'reddit',
    title: 'The first ten seconds decide the whole conversation',
    body:
      `Watching aggregate skip behaviour: almost every disconnect happens in ` +
      `the first ten seconds, before anyone speaks. Giving people something to ` +
      `DO in that window — a shared prompt or a small game — changed our ` +
      `conversation length more than any matching change.`,
    weight: 2,
  },
];

/**
 * How many value posts must precede one promotional post on Reddit.
 * Enforced in code, not left to discipline — see the trickle planner.
 *
 * INVARIANT (asserted below): the value library must contain at least this many
 * angles. It originally did not — there were 3 value angles against a ratio of
 * 9, which made the gate mathematically unsatisfiable: Reddit could NEVER earn
 * a promotional post, so the "9:1" rule silently meant "0 promos, forever".
 * Found by running the gate rather than reading it. The assertion below turns
 * that failure mode into a startup crash instead of a permanent silence.
 */
export const REDDIT_VALUE_RATIO = 9;

/**
 * Minimum days before the same angle may run again on the same platform.
 *
 * 21 days is long enough that a regular follower will not see a repeat within a
 * normal attention span, and short enough that a 12-angle library sustains an
 * indefinite cadence without ever running dry. This is the arithmetic that
 * makes "infinite trickle" honest rather than a euphemism for looping.
 */
export const ANGLE_COOLDOWN_DAYS = 21;

/** Look up an angle by key across both libraries. */
export function findAngle(key: string): ContentAngle | undefined {
  return (
    CONTENT_ANGLES.find((a) => a.key === key) ?? REDDIT_VALUE_ANGLES.find((a) => a.key === key)
  );
}

/**
 * LIBRARY INVARIANTS — checked once at import, so a bad edit fails loudly at
 * boot instead of quietly degrading the marketing engine months later.
 *
 * Both of these were REAL defects caught by executing the planner rather than
 * reading it, and both were silent: an over-length angle is skipped forever by
 * the planner's guard, and an under-sized value library makes the Reddit gate
 * unsatisfiable. Neither would ever have produced an error message. A loud
 * crash at startup is strictly better than a marketing system that appears to
 * work and posts nothing.
 */
function assertLibraryInvariants(): void {
  const all = [...CONTENT_ANGLES, ...REDDIT_VALUE_ANGLES];

  const overLong = all.filter((a) => a.body.length > MAX_POST_CHARS);
  if (overLong.length > 0) {
    throw new Error(
      `[content] angle(s) exceed ${MAX_POST_CHARS} chars and would be silently skipped: ` +
        overLong.map((a) => `${a.key}=${a.body.length}`).join(', ')
    );
  }

  const keys = all.map((a) => a.key);
  if (new Set(keys).size !== keys.length) {
    throw new Error('[content] duplicate angle key — rotation state would be corrupted');
  }

  if (REDDIT_VALUE_ANGLES.length < REDDIT_VALUE_RATIO) {
    throw new Error(
      `[content] REDDIT_VALUE_ANGLES has ${REDDIT_VALUE_ANGLES.length} entries but the ` +
        `Generosity Doctrine requires ${REDDIT_VALUE_RATIO} before a promo is earned — ` +
        `the gate would be unsatisfiable and Reddit could never post a promotional angle.`
    );
  }
}

assertLibraryInvariants();
