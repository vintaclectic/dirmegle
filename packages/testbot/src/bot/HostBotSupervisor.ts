/**
 * HostBotSupervisor — demand-driven host bots
 *
 * The guarantee: a logged-in user who enters the queue ALWAYS gets connected
 * to somebody. Real humans are always preferred; a Charactoid host only steps
 * in when a human would otherwise sit alone staring at a spinner.
 *
 * Why a supervisor instead of a static bot pool:
 *   - A fixed BOT_COUNT either wastes money (bots idling in an empty queue,
 *     burning OpenAI + TTS) or under-serves (one bot, two waiting humans).
 *   - Demand-driven scaling means cost tracks real usage, and the "never wait
 *     alone" promise holds at any queue depth.
 *
 * The loop, once per TICK_MS:
 *   1. Read the live queue depth from the signaling /health endpoint.
 *   2. A human is "lonely" if they've been queued longer than GRACE_MS —
 *      the grace period gives real human-to-human matching first crack.
 *   3. Summon enough hosts to cover the lonely humans (bounded by MAX_HOSTS).
 *   4. Retire idle hosts once humans can pair with each other again.
 *
 * Hosts are summoned one per tick so a burst of arrivals doesn't fork a dozen
 * WebRTC peers at once on a single box.
 */

import type { MatchMode } from '@dirmegle/shared'
import type { AppConfig } from './BotConfig.js'
import { CharactoidBot } from './CharactoidBot.js'

type WrtcModule = typeof import('@roamhq/wrtc')

/** A host bot plus the bookkeeping the supervisor needs to retire it safely. */
interface HostRecord {
  id: number
  bot: CharactoidBot
  /** The queue this host joined; it can only match humans in the same mode. */
  mode: string
  /** When this host was summoned — used for the retirement min-lifetime. */
  startedAt: number
  /** First time we observed this host as surplus; null while it's needed. */
  surplusSince: number | null
}

export interface SupervisorConfig {
  /** How often to reconcile desired vs. actual host count. */
  tickMs: number
  /**
   * How long a human may sit in the queue before we summon a host. This is the
   * single most important knob: too low and bots crowd out real pairings, too
   * high and the user feels the wait.
   */
  graceMs: number
  /** Hard ceiling on concurrent hosts — protects CPU and the OpenAI bill. */
  maxHosts: number
  /** Minimum host lifetime, so a host is never yanked mid-conversation. */
  minHostLifetimeMs: number
  /** How long a host must be surplus before it retires (anti-flap hysteresis). */
  retireAfterMs: number
}

export function loadSupervisorConfig(): SupervisorConfig {
  return {
    tickMs: parseInt(process.env.HOST_TICK_MS || '2000', 10),
    graceMs: parseInt(process.env.HOST_GRACE_MS || '6000', 10),
    maxHosts: parseInt(process.env.HOST_MAX || '8', 10),
    minHostLifetimeMs: parseInt(process.env.HOST_MIN_LIFETIME_MS || '60000', 10),
    retireAfterMs: parseInt(process.env.HOST_RETIRE_AFTER_MS || '30000', 10),
  }
}

/** Shape of the fields we read from the signaling server's /health payload. */
interface QueueSnapshot {
  /** Per-mode queue depth, e.g. { solo: 1, duo: 0, ... }. */
  queues: Record<string, number>
  connections: number
  activeRooms: number
}

/**
 * Minimum participants a mode needs before the server will form a match.
 * Mirrors CONFIG.MATCH_SIZES — a host must top a queue up to THIS number, not
 * merely make the count even. `duo` needs 4 bodies; summoning one bot to join
 * three waiting humans would leave all four stuck forever.
 */
const MODE_MIN_SIZE: Record<string, number> = {
  solo: 2,
  duo: 4,
  trio: 6,
  party: 8,
  arena: 2,
  topic: 2,
}

export class HostBotSupervisor {
  private hosts = new Map<number, HostRecord>()
  private nextHostId = 1
  private timer: ReturnType<typeof setInterval> | null = null
  private ticking = false
  private stopped = false

  /**
   * Per-mode: when we first saw humans waiting in that queue without it
   * clearing. Drives the grace period, so we only summon a host once a human
   * has actually been waiting a while in that specific mode.
   */
  private modeWaitingSince = new Map<string, number>()

  constructor(
    private appConfig: AppConfig,
    private config: SupervisorConfig,
    private wrtc: WrtcModule
  ) {}

  start(): void {
    console.log(
      `[Supervisor] Demand-driven host bots online — grace ${this.config.graceMs}ms, max ${this.config.maxHosts} hosts`
    )
    // Reconcile immediately so a user already waiting at boot isn't stranded
    // for a full tick.
    void this.tick()
    this.timer = setInterval(() => void this.tick(), this.config.tickMs)
  }

  async stop(): Promise<void> {
    this.stopped = true
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    for (const record of this.hosts.values()) {
      record.bot.stop()
    }
    this.hosts.clear()
    console.log('[Supervisor] Stopped, all hosts retired')
  }

  /** Live counts for the ops endpoint / logs. */
  getStatus(): { hosts: number; byMode: Record<string, number> } {
    const byMode: Record<string, number> = {}
    for (const record of this.hosts.values()) {
      byMode[record.mode] = (byMode[record.mode] ?? 0) + 1
    }
    return { hosts: this.hosts.size, byMode }
  }

  /**
   * Read queue depth from signaling. Returns null on failure so a transient
   * blip is treated as "no information" rather than "queue is empty" — we
   * never retire hosts on a failed probe.
   */
  private async readQueue(): Promise<QueueSnapshot | null> {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 4000)
      const res = await fetch(`${this.appConfig.signalingUrl}/health`, {
        signal: controller.signal,
      })
      clearTimeout(timeout)
      if (!res.ok) return null
      const data: any = await res.json()
      const rawQueues = (data?.queues ?? {}) as Record<string, unknown>
      const queues: Record<string, number> = {}
      for (const [mode, depth] of Object.entries(rawQueues)) {
        queues[mode] = Number(depth) || 0
      }
      return {
        queues,
        connections: Number(data?.connections ?? 0),
        activeRooms: Number(data?.activeRooms ?? 0),
      }
    } catch {
      return null
    }
  }

  /**
   * How many of the queued sockets in `mode` are our own hosts. Hosts sitting
   * in the queue must not be mistaken for lonely humans, or the supervisor
   * would summon bots to keep its own bots company — an infinite escalation.
   * A host in a conversation is not in the queue and must not count, or the next
   * lone visitor would be left waiting for it.
   */
  private queuedHostCount(mode: string): number {
    let count = 0
    for (const record of this.hosts.values()) {
      if (record.mode === mode && !record.bot.busy) count++
    }
    return count
  }

  private async tick(): Promise<void> {
    // Ticks overlap if a probe is slow; skip rather than pile up.
    if (this.ticking || this.stopped) return
    this.ticking = true

    try {
      const snapshot = await this.readQueue()
      if (!snapshot) {
        // Probe failed — hold current host count. Never scale on bad data.
        return
      }

      const now = Date.now()

      // Each mode is an independent matching pool: a host in `solo` can never
      // satisfy a human waiting in `duo`. So we reconcile every mode on its own
      // terms and only then apply the global maxHosts ceiling.
      const desiredByMode: Record<string, number> = {}

      for (const [mode, depth] of Object.entries(snapshot.queues)) {
        const minSize = MODE_MIN_SIZE[mode]
        // An unknown mode gets no hosts — better to under-serve than to spawn
        // bots into a queue whose matching rules we don't model.
        if (!minSize) continue

        // Humans waiting = queue depth minus the hosts we put there.
        const humansWaiting = Math.max(0, depth - this.queuedHostCount(mode))

        if (humansWaiting <= 0) {
          this.modeWaitingSince.delete(mode)
          desiredByMode[mode] = 0
          continue
        }

        if (!this.modeWaitingSince.has(mode)) {
          this.modeWaitingSince.set(mode, now)
        }

        const waitedMs = now - (this.modeWaitingSince.get(mode) ?? now)
        if (waitedMs < this.config.graceMs) {
          // Still inside the grace window — give humans first crack at pairing.
          desiredByMode[mode] = 0
          continue
        }

        // Humans that can already form a full match need no help; only the
        // remainder is stranded. Top that remainder up to a full match so the
        // server can actually close it (duo needs 4, not merely an even count).
        const remainder = humansWaiting % minSize
        desiredByMode[mode] = remainder === 0 ? 0 : minSize - remainder
      }

      this.reconcile(desiredByMode, now)
    } finally {
      this.ticking = false
    }
  }

  /**
   * Move actual host counts toward `desiredByMode`, respecting the global
   * ceiling, minimum lifetime, and surplus hysteresis.
   */
  private reconcile(desiredByMode: Record<string, number>, now: number): void {
    // Summon at most one host per tick, so a burst of arrivals doesn't fork
    // many WebRTC peer connections simultaneously. Modes that are short the
    // most hosts are served first.
    let neediestMode: string | null = null
    let largestDeficit = 0

    for (const [mode, desired] of Object.entries(desiredByMode)) {
      const deficit = desired - this.queuedHostCount(mode)
      if (deficit > largestDeficit) {
        largestDeficit = deficit
        neediestMode = mode
      }
    }

    if (neediestMode && this.hosts.size < this.config.maxHosts) {
      void this.summonHost(neediestMode)
      return
    }

    // No deficit anywhere — retire surplus hosts, mode by mode.
    for (const [mode, desired] of Object.entries(this.surplusByMode(desiredByMode))) {
      let surplusToRetire = desired
      if (surplusToRetire <= 0) continue

      for (const record of this.hosts.values()) {
        if (surplusToRetire <= 0) break
        if (record.mode !== mode) continue
        if (record.bot.busy) {
          record.surplusSince = null
          continue
        }

        if (record.surplusSince === null) {
          record.surplusSince = now
          continue
        }

        const surplusFor = now - record.surplusSince
        const aliveFor = now - record.startedAt

        if (surplusFor >= this.config.retireAfterMs && aliveFor >= this.config.minHostLifetimeMs) {
          this.retireHost(record.id)
          surplusToRetire--
        }
      }
    }

    // Any host that is still wanted gets its surplus mark cleared, so the
    // hysteresis timer restarts cleanly next time it becomes surplus.
    for (const record of this.hosts.values()) {
      const desired = desiredByMode[record.mode] ?? 0
      if (this.queuedHostCount(record.mode) <= desired) {
        record.surplusSince = null
      }
    }
  }

  /** How many hosts each mode is over its target. */
  private surplusByMode(desiredByMode: Record<string, number>): Record<string, number> {
    const surplus: Record<string, number> = {}
    for (const record of this.hosts.values()) {
      if (surplus[record.mode] === undefined) {
        const desired = desiredByMode[record.mode] ?? 0
        surplus[record.mode] = this.queuedHostCount(record.mode) - desired
      }
    }
    return surplus
  }

  private async summonHost(mode: string): Promise<void> {
    if (this.hosts.size >= this.config.maxHosts) return

    const id = this.nextHostId++
    console.log(`[Supervisor] Summoning host #${id} into "${mode}" — a user is waiting alone`)

    const bot = new CharactoidBot(id, this.appConfig, this.wrtc, mode as MatchMode)
    const record: HostRecord = { id, bot, mode, startedAt: Date.now(), surplusSince: null }

    // Register before start() so a slow auth can't race a concurrent summon
    // into exceeding maxHosts.
    this.hosts.set(id, record)

    try {
      await bot.start()
    } catch (error) {
      console.error(`[Supervisor] Host #${id} failed to start:`, error)
      this.hosts.delete(id)
    }
  }

  private retireHost(id: number): void {
    const record = this.hosts.get(id)
    if (!record) return

    console.log(`[Supervisor] Retiring host #${id} — real users can pair without it`)
    try {
      record.bot.stop()
    } catch (error) {
      console.error(`[Supervisor] Error stopping host #${id}:`, error)
    }
    this.hosts.delete(id)
  }
}
