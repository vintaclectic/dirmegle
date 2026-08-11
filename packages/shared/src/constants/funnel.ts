/**
 * Funnel constants — the conversion contract.
 *
 * THE HOLE THIS FILLS
 * -------------------
 * The growth layer (constants/growth.ts) answers "how many are here and where
 * did they come from?" It cannot answer "where do we LOSE them?", because
 * `acquisition` only gets a row at *registration* — every visitor who bounced
 * before signing up is invisible to it. That is the majority of all traffic.
 *
 * For a 20,000-user campaign that blind spot is fatal in a specific way: you
 * can double traffic and see no growth, and you will not be able to tell
 * whether the channel was bad or the landing page was. One of those means "stop
 * posting to Reddit"; the other means "fix the button". Guessing wrong costs
 * months. So this file names the steps a human actually walks through, and the
 * funnel service counts arrivals at each one.
 *
 * WHY A CLOSED STEP SET AND NOT FREE-TEXT EVENTS
 * ----------------------------------------------
 * A generic `track(eventName)` API always rots into a thousand inconsistent
 * strings nobody can aggregate ('signup_click', 'clicked-signup', 'SignupCTA').
 * A closed enum means every step is comparable across every channel forever,
 * the SQL is a GROUP BY instead of a research project, and a typo is a compile
 * error rather than a silently lost quarter of the data.
 *
 * PRIVACY POSTURE (load-bearing, not a footnote)
 * ----------------------------------------------
 * Steps carry NO content, no message text, no peer identity — only "an
 * anonymous visitor reached step N". The visitor id is a random client-side
 * token, not a fingerprint, and it is never joined to anything but this
 * visitor's own funnel row. DirMegle's entire pitch is that it is the honest
 * version of random video chat; instrumenting it with surveillance-grade
 * analytics would contradict the product on sight. Retention Doctrine test 1
 * (generous, not predatory): if a user read this file, they would shrug.
 */

/**
 * THE FUNNEL — ordered. Index is the depth.
 *
 * Each step is a real, observable moment in the product, chosen because the
 * drop between it and its neighbour is *actionable*:
 *
 *   land        → they arrived. Denominator for everything.
 *   engaged     → they did not bounce (scrolled/stayed past the fold).
 *                 land→engaged measures whether the channel sent real humans
 *                 or bots/misled clicks. A bad ad shows up exactly here.
 *   cta         → they clicked "start". Measures whether the page *sold* it.
 *   permission  → they saw the camera/mic prompt. THE brutal step of any video
 *                 product, and invisible in every off-the-shelf analytics tool.
 *   media_ready → they granted it. permission→media_ready is the single
 *                 biggest, most fixable leak in a random-video-chat funnel.
 *   queued      → they entered matchmaking.
 *   matched     → they met a human. This is the product working.
 *   activated   → they had a *real* conversation (see ACTIVATION_SECONDS).
 *                 The only step that predicts retention, so it is the one the
 *                 whole funnel is optimised toward.
 *   signup      → they made an account. Deliberately LAST: DirMegle lets you
 *                 try before you register, so demanding the account earlier
 *                 would trade activation for a vanity number.
 *
 * The ordering encodes a product opinion — value first, account second. Moving
 * `signup` earlier would raise signups and lower everything that matters.
 */
export const FUNNEL_STEPS = [
  'land',
  'engaged',
  'cta',
  'permission',
  'media_ready',
  'queued',
  'matched',
  'activated',
  'signup',
] as const;

export type FunnelStep = (typeof FUNNEL_STEPS)[number];

/** Depth of a step, for monotonic advancement. -1 for unknown input. */
export function stepDepth(step: string): number {
  return (FUNNEL_STEPS as readonly string[]).indexOf(step);
}

/**
 * Is `next` a real advance past `current`?
 *
 * The funnel is stored as a HIGH-WATER MARK per visitor, not an event log. That
 * choice matters: a user who reaches `matched`, hangs up, and returns to the
 * lobby must not be recorded as regressing to `queued`, or every re-roll would
 * read as a funnel leak and the numbers would say the product is broken while
 * it is in fact working exactly as designed.
 */
export function isAdvance(current: string | null | undefined, next: string): boolean {
  const n = stepDepth(next);
  if (n < 0) return false;
  if (!current) return true;
  return n > stepDepth(current);
}

/**
 * A conversation must last this long to count as ACTIVATION.
 *
 * 45 seconds is the honest threshold for "they actually talked to someone"
 * rather than skipping through faces. Below this, a match is noise — random
 * video chat has a huge instant-skip rate by nature, and counting those as
 * successes would make a broken matcher look healthy.
 *
 * Tuned to the product, not copied from a blog: DirMegle's own skip behaviour
 * clusters in the first ~10s, and anything past ~40s is overwhelmingly a real
 * exchange. Raising it further would undercount genuine short-but-good chats.
 */
export const ACTIVATION_SECONDS = 45;

/**
 * How long an anonymous visitor's funnel row is kept.
 *
 * 30 days: long enough to see a weekly cohort mature and to attribute a signup
 * back to a landing weeks earlier, short enough that we are not sitting on a
 * pile of stale anonymous rows. Data minimisation is a feature.
 */
export const FUNNEL_RETENTION_DAYS = 30;

/**
 * Steps the CLIENT is allowed to report.
 *
 * Everything else (`matched`, `activated`) is server-observed, because a step
 * the client can assert is a step an attacker can forge — and a forged
 * `activated` would corrupt the one metric we steer the entire company by.
 * The rule: the client may report its own intent; only the server may certify
 * that the product actually worked.
 */
export const CLIENT_REPORTABLE_STEPS = [
  'land',
  'engaged',
  'cta',
  'permission',
  'media_ready',
  'queued',
] as const;

export type ClientReportableStep = (typeof CLIENT_REPORTABLE_STEPS)[number];

export function isClientReportable(step: string): step is ClientReportableStep {
  return (CLIENT_REPORTABLE_STEPS as readonly string[]).includes(step);
}

/**
 * Human labels for the owner dashboard. Kept beside the enum so a new step can
 * never ship with a missing label.
 */
export const FUNNEL_STEP_LABELS: Record<FunnelStep, string> = {
  land: 'Landed',
  engaged: 'Stayed',
  cta: 'Clicked start',
  permission: 'Saw camera prompt',
  media_ready: 'Granted camera',
  queued: 'Entered queue',
  matched: 'Met someone',
  activated: 'Real conversation',
  signup: 'Created account',
};

/**
 * What each drop-off actually MEANS, shown next to the number on the dashboard.
 *
 * This exists because a funnel chart without interpretation gets stared at and
 * not acted on. Naming the likely cause beside the leak is the difference
 * between a dashboard and a decision.
 */
export const FUNNEL_DIAGNOSIS: Record<FunnelStep, string> = {
  land: 'Traffic arriving. If this is flat, the problem is upstream — channels, not product.',
  engaged: 'Bounces. A big drop here means the channel sent the wrong people, or the page loads slowly on mobile.',
  cta: 'The pitch. A big drop here is a copy and layout problem, not a traffic problem.',
  permission: 'Intent to try. Drop here means the CTA promised something the next screen did not explain.',
  media_ready: 'The camera gate — usually the largest single leak. Drop here means we asked before we earned it.',
  queued: 'Ready to match. A drop here points at a broken device picker or a scary-looking lobby.',
  matched: 'Matchmaking supply. A drop here is a CONCURRENCY problem — nobody to match with, not a UX problem.',
  activated: 'Conversation quality. A drop here means people met and immediately left: matching quality or safety.',
  signup: 'Account conversion. A drop here means we never gave them a reason to come back.',
};
