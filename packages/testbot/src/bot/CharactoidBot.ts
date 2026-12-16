import { randomBytes } from 'node:crypto'
/**
 * CharactoidBot - AI-powered human-like bot for Dirmegle
 *
 * Full lifecycle: Auth → Socket → Queue → Match → WebRTC + AI Chat → Rejoin Queue
 */

import { io, Socket } from 'socket.io-client'
import type { MatchMode } from '@dirmegle/shared'
import type { AppConfig, BotConfig, PersonaConfig } from './BotConfig.js'
import { getRandomPersona } from '../ai/PersonaManager.js'
import { ConversationEngine, saysUnder18 } from '../ai/ConversationEngine.js'
import { TTSEngine } from '../ai/TTSEngine.js'
import { VideoSource } from '../webrtc/VideoSource.js'
import { AudioSource } from '../webrtc/AudioSource.js'
import { WebRTCHandler } from '../webrtc/WebRTCHandler.js'

type WrtcModule = typeof import('@roamhq/wrtc')

/**
 * Hosts are always recognisable: "AI_Sophie_k3x9q1". The random tail keeps every
 * name unique, so a host never fails sign-up on a name an earlier one used.
 */
function generateHostUsername(persona: PersonaConfig): string {
  return `AI_${persona.name}_${randomBytes(3).toString('hex')}`
}

function generateEmail(username: string): string {
  return `${username}@bots.dirmegle.com`.toLowerCase()
}

/**
 * All bots join the queue independently — no serialization.
 * This ensures a human user always finds a match instantly.
 */

export class CharactoidBot {
  private socket: Socket | null = null
  private config: BotConfig
  private readonly password = `Aa1!${randomBytes(18).toString('base64url')}`
  private appConfig: AppConfig
  private wrtc: WrtcModule

  // WebRTC
  private videoSource: VideoSource | null = null
  private audioSource: AudioSource | null = null
  private webrtcHandler: WebRTCHandler | null = null

  // AI
  private conversationEngine: ConversationEngine
  private ttsEngine: TTSEngine

  // State
  private isInQueue = false
  private currentMatchId: string | null = null
  private matchedUserId: string | null = null
  private openerTimeout: ReturnType<typeof setTimeout> | null = null
  private ttsInProgress = false
  /** Error code from the most recent auth attempt, used to decide how to retry. */
  private lastAuthError: string | null = null
  /** The matchmaking queue this host serves. */
  private readonly mode: MatchMode

  private get label(): string {
    return `Bot:${this.config.persona.name}#${this.config.id}`
  }

  constructor(id: number, appConfig: AppConfig, wrtc: WrtcModule, mode: MatchMode = 'solo') {
    const persona = getRandomPersona()
    this.config = {
      id,
      username: generateHostUsername(persona),
      token: null,
      userId: null,
      persona,
    }
    this.appConfig = appConfig
    this.wrtc = wrtc
    // A host is summoned for a specific starving queue; it must join THAT queue
    // or it can never pair with the human it was summoned for.
    this.mode = mode

    this.conversationEngine = new ConversationEngine(persona, appConfig.openaiApiKey)
    this.ttsEngine = new TTSEngine(appConfig.openaiApiKey, persona.ttsVoice, appConfig.ttsEnabled)
  }

  async start(): Promise<void> {
    console.log(`[${this.label}] Starting with persona: ${this.config.persona.name} (${this.config.persona.personality.slice(0, 50)}...)`)

    await this.authenticateWithRetry()
    if (!this.config.token) {
      console.error(`[${this.label}] Failed to authenticate after all retries`)
      return
    }

    this.connect()
  }

  /** Authenticate with exponential backoff retry (handles API not being ready yet) */
  private async authenticateWithRetry(maxRetries = 10): Promise<void> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      await this.authenticate()
      if (this.config.token) return // Success

      // A name collision never resolves by waiting — retrying the same taken
      // username just burns all 10 attempts and leaves the user waiting alone.
      // Mint a fresh identity so the next attempt can actually succeed.
      if (this.lastAuthError === 'USERNAME_EXISTS' || this.lastAuthError === 'EMAIL_EXISTS') {
        this.config.username = generateHostUsername(this.config.persona)
        console.log(`[${this.label}] Name was taken — retrying as "${this.config.username}"`)
        continue // Immediate retry: there is nothing to back off from.
      }

      const delay = Math.min(1000 * Math.pow(2, attempt - 1), 30000) // 1s, 2s, 4s, 8s... max 30s
      console.log(`[${this.label}] Auth attempt ${attempt}/${maxRetries} failed, retrying in ${delay / 1000}s...`)
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }

  private async authenticate(): Promise<void> {
    this.lastAuthError = null
    const email = generateEmail(this.config.username)
    const password = this.password

    try {
      // Try login first
      const loginRes = await fetch(`${this.appConfig.apiUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const loginData = await loginRes.json()

      if (loginData.success) {
        this.config.token = loginData.data.token
        this.config.userId = loginData.data.user?.id || null
        console.log(`[${this.label}] Logged in`)
        return
      }

      // Register with the human-like username
      const sexOptions: Array<'male' | 'female'> = ['male', 'female']
      const countryOptions = [
        { name: 'United States', code: 'US' },
        { name: 'United Kingdom', code: 'GB' },
        { name: 'Canada', code: 'CA' },
        { name: 'Australia', code: 'AU' },
        { name: 'Germany', code: 'DE' },
        { name: 'France', code: 'FR' },
      ]
      const randomSex = sexOptions[this.config.id % 2]
      const randomCountry = countryOptions[this.config.id % countryOptions.length]

      const registerRes = await fetch(`${this.appConfig.apiUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: this.config.username,
          email,
          password,
          sex: randomSex,
          country: randomCountry.name,
          countryCode: randomCountry.code,
        }),
      })
      const registerData = await registerRes.json()

      if (registerData.success) {
        this.config.token = registerData.data.token
        this.config.userId = registerData.data.user?.id || null
        console.log(`[${this.label}] Registered and logged in`)
      } else {
        this.lastAuthError = registerData.error?.code ?? null
        console.error(`[${this.label}] Auth failed:`, registerData.error)
      }
    } catch (error) {
      console.error(`[${this.label}] Auth error:`, (error as Error).message)
    }
  }

  private connect(): void {
    console.log(`[${this.label}] Connecting to ${this.appConfig.signalingUrl}...`)

    this.socket = io(this.appConfig.signalingUrl, {
      auth: { token: this.config.token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    })

    this.socket.on('connect', () => {
      console.log(`[${this.label}] Connected to signaling server`)
      // Delay before joining queue — give the server time to finish its onConnect handler
      // (which clears stale queues, sets up user state, etc.)
      setTimeout(() => this.joinQueue(), 500)
    })

    this.socket.on('disconnect', (reason) => {
      console.log(`[${this.label}] Disconnected: ${reason}`)
      this.isInQueue = false
      this.cleanupMatch()
    })

    this.socket.on('connect_error', (error) => {
      console.error(`[${this.label}] Connection error:`, error.message)
    })

    // Matchmaking events
    this.socket.on('matchmaking:searching', (data: any) => {
      console.log(`[${this.label}] In queue - Position: ${data.queuePosition}`)
    })

    this.socket.on('matchmaking:error', (data: any) => {
      console.error(`[${this.label}] Matchmaking error: ${data.code} - ${data.message}`)
      this.isInQueue = false

      // If stuck in IN_MATCH state, force-leave the match first
      if (data.code === 'IN_MATCH' && this.socket) {
        console.log(`[${this.label}] Forcing match leave to clear stale state...`)
        this.socket.emit('match:leave')
        this.cleanupMatch()
      }

      setTimeout(() => this.joinQueue(), 3000)
    })

    this.socket.on('matchmaking:found', (data: any) => {
      console.log(`[${this.label}] Match found! matchId=${data.matchId}`)
      this.isInQueue = false
    })

    this.socket.on('match:joined', (match: any) => {
      console.log(`[${this.label}] Joined match: ${match.id}`)
      this.currentMatchId = match.id

      // Extract the other participant's userId
      if (match.participants) {
        for (const p of match.participants) {
          const pid = p.odificuserId || p.id
          if (pid !== this.config.userId) {
            this.matchedUserId = pid
            console.log(`[${this.label}] Matched with user: ${pid}`)
            break
          }
        }
      }

      // Initialize WebRTC components for this match
      this.initializeWebRTC()
    })

    this.socket.on('match:ended', (data: any) => {
      console.log(`[${this.label}] Match ended:`, data?.reason || 'unknown')
      this.cleanupMatch()
      setTimeout(() => this.joinQueue(), 2000)
    })

    this.socket.on('match:participant_left', (data: any) => {
      console.log(`[${this.label}] Participant left: ${data?.odificuserId}`)
      // Leave the match from our side too, so server clears our IN_MATCH state
      if (this.socket) {
        this.socket.emit('match:leave')
      }
      this.cleanupMatch()
      setTimeout(() => this.joinQueue(), 2000)
    })

    // WebRTC signaling
    this.socket.on('webrtc:offer', async (data: { fromUserId: string; sdp: RTCSessionDescriptionInit }) => {
      console.log(`[${this.label}] Received WebRTC offer from ${data.fromUserId}`)
      this.matchedUserId = data.fromUserId

      if (!this.webrtcHandler) {
        this.initializeWebRTC()
      }

      try {
        const answer = await this.webrtcHandler!.handleOffer(data.sdp)
        this.socket!.emit('webrtc:answer', {
          targetUserId: data.fromUserId,
          sdp: answer,
        })
        console.log(`[${this.label}] Sent WebRTC answer`)
      } catch (error) {
        console.error(`[${this.label}] Error handling offer:`, error)
      }
    })

    this.socket.on('webrtc:ice-candidate', async (data: { fromUserId: string; candidate: RTCIceCandidateInit }) => {
      if (this.webrtcHandler) {
        await this.webrtcHandler.addIceCandidate(data.candidate)
      }
    })

    // Socket error
    this.socket.on('error', (error: any) => {
      console.error(`[${this.label}] Socket error:`, error)
    })
  }

  private initializeWebRTC(): void {
    // Clean up existing
    this.videoSource?.stop()
    this.audioSource?.stop()
    this.webrtcHandler?.close()

    const { nonstandard } = this.wrtc

    // Create video and audio sources
    this.videoSource = new VideoSource(
      nonstandard as any,
      this.config.persona.avatarColor,
      this.config.persona.name,
    )
    this.audioSource = new AudioSource(nonstandard as any)

    // Start pumping frames and audio
    this.videoSource.start()
    this.audioSource.start()

    // Create WebRTC handler
    this.webrtcHandler = new WebRTCHandler(
      this.wrtc,
      this.videoSource,
      this.audioSource,
      {
        onIceCandidate: (candidate) => {
          if (this.socket && this.matchedUserId) {
            this.socket.emit('webrtc:ice-candidate', {
              targetUserId: this.matchedUserId,
              candidate,
            })
          }
        },
        onDataChannelMessage: (data) => this.handleDataChannelMessage(data),
        onDataChannelOpen: () => this.onDataChannelReady(),
        onDataChannelClose: () => {
          console.log(`[${this.label}] Data channel closed`)
        },
        onConnectionStateChange: (state) => {
          if (state === 'connected') {
            console.log(`[${this.label}] WebRTC connected!`)
          } else if (state === 'failed' || state === 'disconnected') {
            console.log(`[${this.label}] WebRTC ${state}`)
          }
        },
      },
      this.label,
    )
  }

  private onDataChannelReady(): void {
    console.log(`[${this.label}] Data channel ready - scheduling opener`)

    // Send opening message after 3-6 seconds
    const delay = 3000 + Math.random() * 3000
    this.openerTimeout = setTimeout(async () => {
      const opener = this.conversationEngine.generateOpener()
      this.sendChat(opener)
      await this.speakText(opener)
    }, delay)
  }

  private async handleDataChannelMessage(data: any): Promise<void> {
    if (data.type === 'chat' || data.type === 'chat:encrypted') {
      const content = data.content || data.text || ''
      if (!content) return

      // Adults only. Pause the account for review, the same as a person reporting it.
      if (saysUnder18(content)) {
        const reportedId = this.matchedUserId
        this.sendChat('DirMegle is for adults only, so I have to end this chat. Take care.')
        await new Promise(resolve => setTimeout(resolve, 2000))
        this.socket?.emit('match:report', {
          odificuserId: reportedId,
          reason: 'underage',
          details: 'Told an AI host they are under 18.',
          block: true,
        }, () => {})
        return
      }

      // Simulate thinking delay
      const delay = ConversationEngine.getResponseDelay()
      await new Promise(resolve => setTimeout(resolve, delay))

      // Generate AI response
      const response = await this.conversationEngine.respond(content)

      // Send text response immediately
      this.sendChat(response)

      // Generate and play TTS (async, non-blocking)
      this.speakText(response)
    }
  }

  private sendChat(content: string): void {
    if (!this.webrtcHandler?.isDataChannelOpen()) return

    this.webrtcHandler.sendDataChannelMessage({
      type: 'chat',
      content,
      senderId: this.config.userId || this.config.username,
      senderName: this.config.persona.name,
      timestamp: Date.now(),
    })
  }

  private async speakText(text: string): Promise<void> {
    if (this.ttsInProgress) return
    this.ttsInProgress = true

    try {
      const chunks = await this.ttsEngine.textToSpeechPCM(text)
      if (chunks.length > 0 && this.audioSource && this.videoSource) {
        this.videoSource.isSpeaking = true
        this.audioSource.enqueueTTSAudio(chunks)

        // Wait for audio to finish playing, then stop mouth animation
        const durationMs = chunks.length * 10
        setTimeout(() => {
          if (this.videoSource) {
            this.videoSource.isSpeaking = false
          }
        }, durationMs)
      }
    } catch (error) {
      console.error(`[${this.label}] TTS error:`, error)
    } finally {
      this.ttsInProgress = false
    }
  }

  private joinQueue(): void {
    if (this.isInQueue || !this.socket?.connected) return

    console.log(`[${this.label}] Joining matchmaking queue...`)

    this.socket.emit('matchmaking:join', {
      mode: this.mode,
      interests: this.config.persona.interests.slice(0, 3),
      vibe: 'casual',
    })

    this.isInQueue = true
  }

  private cleanupMatch(): void {
    if (this.openerTimeout) {
      clearTimeout(this.openerTimeout)
      this.openerTimeout = null
    }

    this.videoSource?.stop()
    this.audioSource?.stop()
    this.webrtcHandler?.close()

    this.videoSource = null
    this.audioSource = null
    this.webrtcHandler = null
    this.currentMatchId = null
    this.matchedUserId = null
    this.ttsInProgress = false

    // Reset conversation for next match
    this.conversationEngine.reset()
  }

  /** True while talking to someone: not free for others, not to be retired. */
  get busy(): boolean {
    return this.matchedUserId !== null
  }

  stop(): void {
    console.log(`[${this.label}] Stopping...`)
    this.cleanupMatch()

    if (this.socket) {
      this.socket.emit('matchmaking:leave')
      this.socket.disconnect()
      this.socket = null
    }

    this.isInQueue = false
  }
}
