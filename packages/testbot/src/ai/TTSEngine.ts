/**
 * TTSEngine - OpenAI Text-to-Speech for bot voice output
 *
 * Generates PCM audio from text using OpenAI's TTS API.
 * Output: 48kHz 16-bit mono Int16Array chunks (10ms each = 480 samples).
 */

import OpenAI from 'openai'

export class TTSEngine {
  private client: OpenAI
  private voice: string
  private enabled: boolean

  constructor(apiKey: string, voice: string, enabled: boolean) {
    this.client = new OpenAI({ apiKey: apiKey || 'unset' })
    this.voice = voice
    this.enabled = enabled
  }

  /**
   * Convert text to PCM audio chunks suitable for RTCAudioSource.
   * Returns 10ms chunks of 48kHz 16-bit mono PCM.
   */
  async textToSpeechPCM(text: string): Promise<Int16Array[]> {
    if (!this.enabled || !text.trim()) return []

    try {
      const response = await this.client.audio.speech.create({
        model: 'tts-1',
        voice: this.voice as any,
        input: text,
        response_format: 'pcm', // Raw 24kHz 16-bit mono PCM
      })

      const buffer = Buffer.from(await response.arrayBuffer())
      // TTS API returns 24kHz PCM, we need 48kHz for WebRTC
      const pcm24k = new Int16Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 2)
      const pcm48k = resample24to48(pcm24k)

      // Split into 10ms chunks (480 samples at 48kHz)
      return splitIntoChunks(pcm48k, 480)
    } catch (error) {
      console.error('[TTS] failed:', (error as Error).message)
      return []
    }
  }
}

/** Simple 2x upsampling from 24kHz to 48kHz using linear interpolation */
function resample24to48(input: Int16Array): Int16Array {
  const output = new Int16Array(input.length * 2)
  for (let i = 0; i < input.length - 1; i++) {
    output[i * 2] = input[i]
    output[i * 2 + 1] = Math.round((input[i] + input[i + 1]) / 2)
  }
  // Last sample
  if (input.length > 0) {
    output[(input.length - 1) * 2] = input[input.length - 1]
    output[(input.length - 1) * 2 + 1] = input[input.length - 1]
  }
  return output
}

/** Split a PCM buffer into fixed-size chunks */
function splitIntoChunks(pcm: Int16Array, chunkSize: number): Int16Array[] {
  const chunks: Int16Array[] = []
  for (let i = 0; i < pcm.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, pcm.length)
    const chunk = new Int16Array(chunkSize) // Zero-padded if last chunk is short
    chunk.set(pcm.subarray(i, end))
    chunks.push(chunk)
  }
  return chunks
}
