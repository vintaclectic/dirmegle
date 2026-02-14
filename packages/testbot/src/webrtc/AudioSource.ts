/**
 * AudioSource - PCM audio source for bot audio feed
 *
 * Pumps 10ms audio chunks (480 samples at 48kHz, 16-bit mono) to RTCAudioSource.
 * When idle, sends silence. When TTS audio is enqueued, plays those chunks.
 */

// @roamhq/wrtc types
interface RTCAudioSource {
  createTrack(): MediaStreamTrack
  onData(data: { samples: Int16Array; sampleRate: number; bitsPerSample: number; channelCount: number; numberOfFrames: number }): void
}

const SAMPLE_RATE = 48000
const SAMPLES_PER_FRAME = 480 // 10ms at 48kHz
const PUMP_INTERVAL = 10 // 10ms

export class AudioSource {
  private audioSource: RTCAudioSource
  private track: MediaStreamTrack
  private interval: ReturnType<typeof setInterval> | null = null
  private queue: Int16Array[] = []
  private silence: Int16Array
  private _isSpeaking = false

  constructor(wrtcNonstandard: { RTCAudioSource: new () => RTCAudioSource }) {
    this.audioSource = new wrtcNonstandard.RTCAudioSource()
    this.track = this.audioSource.createTrack()
    this.silence = new Int16Array(SAMPLES_PER_FRAME) // All zeros = silence
  }

  getTrack(): MediaStreamTrack {
    return this.track
  }

  get isSpeaking(): boolean {
    return this._isSpeaking
  }

  start(): void {
    if (this.interval) return

    this.interval = setInterval(() => {
      const samples = this.queue.length > 0 ? this.queue.shift()! : this.silence
      this._isSpeaking = this.queue.length > 0

      this.audioSource.onData({
        samples,
        sampleRate: SAMPLE_RATE,
        bitsPerSample: 16,
        channelCount: 1,
        numberOfFrames: SAMPLES_PER_FRAME,
      })
    }, PUMP_INTERVAL)
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval)
      this.interval = null
    }
    this.queue = []
    this._isSpeaking = false
  }

  /** Enqueue TTS audio chunks for playback */
  enqueueTTSAudio(chunks: Int16Array[]): void {
    this.queue.push(...chunks)
  }

  /** Clear any pending audio */
  clearQueue(): void {
    this.queue = []
    this._isSpeaking = false
  }
}
