/**
 * Growth scheduler — the heartbeat that makes the concurrency ratchet real.
 *
 * WHY THIS LIVES IN THE API AND NOT THE WORKER
 * -------------------------------------------
 * The workers package is BullMQ + Redis. Concurrency sampling has none of the
 * properties that justify a queue: it is a single sub-millisecond SQLite write,
 * it must happen on a wall-clock tick rather than in response to an event, and
 * a missed sample is worth nothing to retry (the moment has passed — you cannot
 * re-measure how many people were online 90 seconds ago).
 *
 * Putting it behind Redis would mean the product's most important metric stops
 * being recorded whenever Redis hiccups, in exchange for zero benefit. So it
 * runs here, on a plain interval, next to the database it writes to.
 *
 * THE SINGLE-WRITER PROBLEM (and why it's already solved)
 * The API runs in PM2 cluster mode, so N processes each start this scheduler and
 * all of them fire at roughly the same second. That is fine, and deliberately
 * so: `sampleConcurrency` is idempotent on the UTC-minute key and takes MAX() on
 * conflict, so four workers writing the same minute produce one correct row. No
 * leader election, no lock table, no coordination — the schema absorbs it. That
 * is the cheapest correct answer, and it degrades gracefully if the process
 * count ever changes.
 *
 * Milestone broadcasts are likewise protected by the UNIQUE(metric, threshold)
 * index, so only one process in the cluster can ever win a given announcement.
 */

import { sampleConcurrency, pruneSamples } from './growth.js';
import { emitTrickleCandidate, emitEvergreenCandidate } from './broadcast.js';
import { pruneFunnel } from './funnel.js';
import { CONCURRENCY_SAMPLE_INTERVAL_MS } from '@dirmegle/shared';

let sampleTimer: ReturnType<typeof setInterval> | null = null;
let pruneTimer: ReturnType<typeof setInterval> | null = null;
let trickleTimer: ReturnType<typeof setInterval> | null = null;

/** Nightly-ish prune cadence. Exact timing is irrelevant for a rollup. */
const PRUNE_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6h

/**
 * How often we *consider* posting. The broadcast module enforces the real
 * cadence limits (90-minute gap, 6/day) and returns 'nothing_interesting' when
 * the facts don't warrant a post — so checking every 2 hours mostly results in
 * a decision not to post, which is the correct and intended outcome.
 */
const TRICKLE_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2h

/**
 * Start the growth heartbeat. Idempotent — a second call is a no-op, so a
 * hot-reload in development cannot end up with two sets of timers.
 */
export function startGrowthScheduler(): void {
  if (sampleTimer) return;

  // Take an immediate reading so a restart doesn't leave a gap in the curve
  // and so `activeNow` is populated before the first minute elapses.
  try {
    sampleConcurrency();
  } catch (err) {
    console.error('[growth] initial sample failed:', (err as Error).message);
  }

  sampleTimer = setInterval(() => {
    try {
      sampleConcurrency();
    } catch (err) {
      console.error('[growth] sample failed:', (err as Error).message);
    }
  }, CONCURRENCY_SAMPLE_INTERVAL_MS);

  pruneTimer = setInterval(() => {
    try {
      pruneSamples();
    } catch (err) {
      console.error('[growth] prune failed:', (err as Error).message);
    }
    try {
      // Anonymous funnel rows past their retention window. Data minimisation
      // as a scheduled habit — a row we no longer use is pure liability.
      pruneFunnel();
    } catch (err) {
      console.error('[growth] funnel prune failed:', (err as Error).message);
    }
  }, PRUNE_INTERVAL_MS);

  /**
   * The trickle campaign. Opt-in via env because an automated marketing loop
   * must never switch itself on by surprise in a dev or staging environment —
   * spooling staging numbers as real-world post candidates would pollute the
   * approval queue with garbage Vinta then has to sort through.
   */
  if (process.env.GROWTH_TRICKLE === '1') {
    /**
     * PLATFORM ROTATION — why the trickle alternates instead of firing one lane.
     *
     * `emitTrickleCandidate` posts live facts and falls back to evergreen, which
     * is the right behaviour for the broad lane (X and friends). Reddit is a
     * different country: the Generosity Doctrine requires 9 genuine
     * contributions before a single promotional post is earned, so its lane has
     * to run on its OWN cadence or those 9 contributions never get made and the
     * gate never opens. Alternating gives Reddit a steady drip of real value
     * while the broad lane carries the announcements.
     *
     * The counter is process-local and that is fine: it only decides which lane
     * is *considered* next, and the trickle budget plus the rotation cooldown —
     * both durable in SQLite — are what actually prevent over-posting. A
     * restart re-rolling the lane order costs nothing.
     */
    let tick = 0;
    trickleTimer = setInterval(() => {
      const useReddit = tick++ % 3 === 2; // roughly one Reddit slot in three
      const run = useReddit
        ? emitEvergreenCandidate('reddit')
        : emitTrickleCandidate();
      void run.catch((err) =>
        console.error('[growth] trickle failed:', (err as Error).message)
      );
    }, TRICKLE_CHECK_INTERVAL_MS);
    console.log('[growth] trickle campaign ARMED (approve-first, broad + reddit lanes)');
  }

  // unref() so these timers can never hold the process open during a shutdown.
  sampleTimer.unref?.();
  pruneTimer?.unref?.();
  trickleTimer?.unref?.();

  console.log(
    `[growth] scheduler started (sampling every ${CONCURRENCY_SAMPLE_INTERVAL_MS / 1000}s)`
  );
}

/** Stop the heartbeat. Called on graceful shutdown. */
export function stopGrowthScheduler(): void {
  if (sampleTimer) clearInterval(sampleTimer);
  if (pruneTimer) clearInterval(pruneTimer);
  if (trickleTimer) clearInterval(trickleTimer);
  sampleTimer = null;
  pruneTimer = null;
  trickleTimer = null;
}
