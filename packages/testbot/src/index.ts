/**
 * Dirmegle Test Bot
 *
 * A bot that stays in the matchmaking queue for testing purposes.
 * When matched, it simulates a connection so you can test the UI flow.
 */

import { io, Socket } from 'socket.io-client'

// Configuration
const SIGNALING_URL = process.env.SIGNALING_URL || 'http://localhost:4501'
const API_URL = process.env.API_URL || 'http://localhost:4500'
const BOT_COUNT = parseInt(process.env.BOT_COUNT || '1', 10)

interface BotConfig {
  id: number
  username: string
  token: string | null
}

class TestBot {
  private socket: Socket | null = null
  private config: BotConfig
  private isInQueue = false
  private currentMatchId: string | null = null

  constructor(id: number) {
    this.config = {
      id,
      username: `TestBot_${id}`,
      token: null,
    }
  }

  async start(): Promise<void> {
    console.log(`[Bot ${this.config.id}] Starting...`)

    // First, register/login the bot user
    await this.authenticate()

    if (!this.config.token) {
      console.error(`[Bot ${this.config.id}] Failed to authenticate`)
      return
    }

    // Connect to signaling server
    this.connect()
  }

  private async authenticate(): Promise<void> {
    const email = `testbot${this.config.id}@dirmegle.local`
    const password = 'BotPassword123!'

    try {
      // Try to login first
      const loginRes = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })

      const loginData = await loginRes.json()

      if (loginData.success) {
        this.config.token = loginData.data.token
        console.log(`[Bot ${this.config.id}] Logged in as ${this.config.username}`)
        return
      }

      // If login failed, try to register
      const registerRes = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: this.config.username,
          email,
          password,
        }),
      })

      const registerData = await registerRes.json()

      if (registerData.success) {
        this.config.token = registerData.data.token
        console.log(`[Bot ${this.config.id}] Registered and logged in as ${this.config.username}`)
      } else {
        console.error(`[Bot ${this.config.id}] Auth failed:`, registerData.error)
      }
    } catch (error) {
      console.error(`[Bot ${this.config.id}] Auth error:`, error)
    }
  }

  private connect(): void {
    console.log(`[Bot ${this.config.id}] Connecting to ${SIGNALING_URL}...`)

    this.socket = io(SIGNALING_URL, {
      auth: { token: this.config.token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    })

    this.socket.on('connect', () => {
      console.log(`[Bot ${this.config.id}] Connected to signaling server`)
      this.joinQueue()
    })

    this.socket.on('disconnect', (reason) => {
      console.log(`[Bot ${this.config.id}] Disconnected: ${reason}`)
      this.isInQueue = false
    })

    this.socket.on('connect_error', (error) => {
      console.error(`[Bot ${this.config.id}] Connection error:`, error.message)
    })

    // Matchmaking events
    this.socket.on('matchmaking:searching', (data) => {
      console.log(`[Bot ${this.config.id}] In queue - Position: ${data.queuePosition}, Est. wait: ${data.estimatedWait}s`)
    })

    this.socket.on('matchmaking:error', (data) => {
      console.error(`[Bot ${this.config.id}] Matchmaking error: ${data.code} - ${data.message}`)
    })

    this.socket.on('matchmaking:queue-status', (data) => {
      console.log(`[Bot ${this.config.id}] Queue status:`, data)
    })

    this.socket.on('matchmaking:match-found', (data) => {
      console.log(`[Bot ${this.config.id}] Match found!`, data)
      this.handleMatchFound(data)
    })

    this.socket.on('match:joined', (data) => {
      console.log(`[Bot ${this.config.id}] Joined match:`, data)
      this.currentMatchId = data.matchId
    })

    this.socket.on('match:ended', (data) => {
      console.log(`[Bot ${this.config.id}] Match ended:`, data)
      this.currentMatchId = null
      // Rejoin queue after match ends
      setTimeout(() => this.joinQueue(), 2000)
    })

    this.socket.on('match:participant-left', (data) => {
      console.log(`[Bot ${this.config.id}] Participant left:`, data)
      // Rejoin queue after participant leaves
      setTimeout(() => this.joinQueue(), 2000)
    })

    // WebRTC signaling events (we'll just acknowledge them)
    this.socket.on('webrtc:offer', (data) => {
      console.log(`[Bot ${this.config.id}] Received WebRTC offer from ${data.from}`)
      // In a real bot, we would respond with an answer
      // For now, just acknowledge it
    })

    this.socket.on('webrtc:ice-candidate', (data) => {
      console.log(`[Bot ${this.config.id}] Received ICE candidate from ${data.from}`)
    })

    // Chat events
    this.socket.on('chat:message', (data) => {
      console.log(`[Bot ${this.config.id}] Chat message:`, data.content)
      // Auto-respond to messages
      this.sendChatMessage(this.getAutoResponse(data.content))
    })

    // Error handling
    this.socket.on('error', (error) => {
      console.error(`[Bot ${this.config.id}] Socket error:`, error)
    })
  }

  private joinQueue(): void {
    if (this.isInQueue || !this.socket?.connected) {
      return
    }

    console.log(`[Bot ${this.config.id}] Joining matchmaking queue...`)

    this.socket.emit('matchmaking:join', {
      mode: 'solo',
      interests: ['testing', 'bots', 'tech'],
      vibe: 'casual',
    })

    this.isInQueue = true
  }

  private handleMatchFound(data: { matchId: string; participants: unknown[] }): void {
    console.log(`[Bot ${this.config.id}] Handling match found for match ${data.matchId}`)
    this.isInQueue = false

    // Signal ready
    this.socket?.emit('match:ready', { matchId: data.matchId })
  }

  private sendChatMessage(content: string): void {
    if (!this.socket?.connected || !this.currentMatchId) {
      return
    }

    this.socket.emit('chat:message', {
      matchId: this.currentMatchId,
      content,
    })
  }

  private getAutoResponse(message: string): string {
    const responses = [
      "Hi! I'm a test bot. How can I help?",
      "That's interesting! Tell me more.",
      "I'm just here for testing purposes.",
      "Feel free to test any features!",
      "Nice to meet you! I'm a friendly bot.",
    ]

    const lowerMessage = message.toLowerCase()

    if (lowerMessage.includes('hello') || lowerMessage.includes('hi')) {
      return "Hello! I'm TestBot, here to help you test Dirmegle!"
    }

    if (lowerMessage.includes('how are you')) {
      return "I'm doing great! Just hanging out in the matchmaking queue."
    }

    if (lowerMessage.includes('bye') || lowerMessage.includes('goodbye')) {
      return "Goodbye! It was nice chatting with you!"
    }

    // Return a random response
    return responses[Math.floor(Math.random() * responses.length)]
  }

  stop(): void {
    console.log(`[Bot ${this.config.id}] Stopping...`)

    if (this.socket) {
      this.socket.emit('matchmaking:leave')
      this.socket.disconnect()
      this.socket = null
    }

    this.isInQueue = false
    this.currentMatchId = null
  }
}

// Main entry point
async function main() {
  console.log(`
  ==========================================
   Dirmegle Test Bot System
  ==========================================
   Signaling: ${SIGNALING_URL}
   API:       ${API_URL}
   Bot Count: ${BOT_COUNT}
  ==========================================
  `)

  const bots: TestBot[] = []

  // Create and start bots
  for (let i = 1; i <= BOT_COUNT; i++) {
    const bot = new TestBot(i)
    bots.push(bot)
    await bot.start()

    // Stagger bot starts to avoid overwhelming the server
    if (i < BOT_COUNT) {
      await new Promise(resolve => setTimeout(resolve, 1000))
    }
  }

  console.log(`\n[System] All ${BOT_COUNT} bot(s) started. Press Ctrl+C to stop.\n`)

  // Handle graceful shutdown
  process.on('SIGINT', () => {
    console.log('\n[System] Shutting down bots...')
    bots.forEach(bot => bot.stop())
    setTimeout(() => process.exit(0), 1000)
  })

  process.on('SIGTERM', () => {
    console.log('\n[System] Shutting down bots...')
    bots.forEach(bot => bot.stop())
    setTimeout(() => process.exit(0), 1000)
  })
}

main().catch(console.error)
