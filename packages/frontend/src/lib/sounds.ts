/**
 * Sound Effects System - Web Audio API synthesized sounds
 *
 * Profit-strategic audio feedback:
 * - matchJoin: Dopamine-triggering "ding" that makes finding a match feel rewarding
 * - matchDisconnect: Soft fade-out that creates a void, pushing users to find next match
 * - matchSkip: Quick swoosh that makes skipping feel effortless and encourages exploration
 * - queueWaiting: Subtle ambient pulse that maintains engagement during wait
 *
 * All sounds are synthesized via Web Audio API — zero network requests, <1KB code.
 */

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    audioCtx = new AudioContext()
  }
  // Resume if suspended (browsers require user gesture first)
  if (audioCtx.state === 'suspended') {
    audioCtx.resume()
  }
  return audioCtx
}

/**
 * Match Join — Bright ascending two-tone "ding-ding" with shimmer
 * Emotional effect: Excitement, reward, anticipation of new connection
 * Inspired by slot machine "win" sounds — dopamine trigger
 */
export function playMatchJoin(): void {
  try {
    const ctx = getAudioContext()
    const now = ctx.currentTime

    // First tone — warm major third
    const osc1 = ctx.createOscillator()
    const gain1 = ctx.createGain()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(523.25, now) // C5
    osc1.frequency.exponentialRampToValueAtTime(659.25, now + 0.08) // E5
    gain1.gain.setValueAtTime(0.3, now)
    gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.35)
    osc1.connect(gain1).connect(ctx.destination)
    osc1.start(now)
    osc1.stop(now + 0.35)

    // Second tone — bright octave (delayed)
    const osc2 = ctx.createOscillator()
    const gain2 = ctx.createGain()
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(783.99, now + 0.1) // G5
    osc2.frequency.exponentialRampToValueAtTime(1046.5, now + 0.2) // C6
    gain2.gain.setValueAtTime(0, now)
    gain2.gain.setValueAtTime(0.25, now + 0.1)
    gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.5)
    osc2.connect(gain2).connect(ctx.destination)
    osc2.start(now + 0.1)
    osc2.stop(now + 0.5)

    // Shimmer overtone — adds sparkle
    const osc3 = ctx.createOscillator()
    const gain3 = ctx.createGain()
    osc3.type = 'triangle'
    osc3.frequency.setValueAtTime(2093, now + 0.15) // C7
    gain3.gain.setValueAtTime(0, now)
    gain3.gain.setValueAtTime(0.08, now + 0.15)
    gain3.gain.exponentialRampToValueAtTime(0.01, now + 0.6)
    osc3.connect(gain3).connect(ctx.destination)
    osc3.start(now + 0.15)
    osc3.stop(now + 0.6)
  } catch {
    // Audio not available — fail silently
  }
}

/**
 * Match Disconnect — Descending soft tone with reverb-like tail
 * Emotional effect: Gentle loss, slight void that motivates finding next match
 * Not harsh — just enough to signal "they're gone" and create desire for reconnection
 */
export function playMatchDisconnect(): void {
  try {
    const ctx = getAudioContext()
    const now = ctx.currentTime

    // Descending tone
    const osc1 = ctx.createOscillator()
    const gain1 = ctx.createGain()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(440, now) // A4
    osc1.frequency.exponentialRampToValueAtTime(330, now + 0.3) // E4
    osc1.frequency.exponentialRampToValueAtTime(220, now + 0.7) // A3
    gain1.gain.setValueAtTime(0.2, now)
    gain1.gain.exponentialRampToValueAtTime(0.08, now + 0.3)
    gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.8)
    osc1.connect(gain1).connect(ctx.destination)
    osc1.start(now)
    osc1.stop(now + 0.8)

    // Soft undertone for warmth
    const osc2 = ctx.createOscillator()
    const gain2 = ctx.createGain()
    osc2.type = 'triangle'
    osc2.frequency.setValueAtTime(220, now) // A3
    osc2.frequency.exponentialRampToValueAtTime(165, now + 0.6) // E3
    gain2.gain.setValueAtTime(0.1, now)
    gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.7)
    osc2.connect(gain2).connect(ctx.destination)
    osc2.start(now)
    osc2.stop(now + 0.7)
  } catch {
    // Audio not available
  }
}

/**
 * Match Skip / Next — Quick swoosh-pop with upward energy
 * Emotional effect: Momentum, "there's someone better next", FOMO-driven exploration
 * Fast and punchy to make rapid skipping feel fluid and addictive
 */
export function playMatchSkip(): void {
  try {
    const ctx = getAudioContext()
    const now = ctx.currentTime

    // Noise burst (swoosh)
    const bufferSize = ctx.sampleRate * 0.08
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const noiseData = noiseBuffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      noiseData[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize)
    }

    const noiseSource = ctx.createBufferSource()
    noiseSource.buffer = noiseBuffer

    // Bandpass filter for swoosh character
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(800, now)
    filter.frequency.exponentialRampToValueAtTime(3000, now + 0.06)
    filter.Q.value = 2

    const noiseGain = ctx.createGain()
    noiseGain.gain.setValueAtTime(0.15, now)
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.08)

    noiseSource.connect(filter).connect(noiseGain).connect(ctx.destination)
    noiseSource.start(now)

    // Pop tone at the end
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(600, now + 0.04)
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.1)
    gain.gain.setValueAtTime(0, now)
    gain.gain.setValueAtTime(0.18, now + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now + 0.04)
    osc.stop(now + 0.2)
  } catch {
    // Audio not available
  }
}

/**
 * Queue Waiting Pulse — Subtle ambient "boop" played periodically
 * Emotional effect: "Something's happening", maintains engagement, prevents tab-away
 * Should be called on a timer (e.g., every 3-4 seconds) while in queue
 */
export function playQueuePulse(): void {
  try {
    const ctx = getAudioContext()
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(440, now) // A4
    osc.frequency.exponentialRampToValueAtTime(494, now + 0.15) // B4 — slight rise = anticipation
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(0.06, now + 0.03) // Very soft
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.3)
  } catch {
    // Audio not available
  }
}

/**
 * Resume AudioContext after user interaction.
 * Call this on the first click/tap to unlock audio on mobile browsers.
 */
export function unlockAudio(): void {
  try {
    getAudioContext()
  } catch {
    // Not available
  }
}
