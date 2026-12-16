/**
 * Charactoid Bot Configuration & Types
 */

export interface PersonaConfig {
  name: string
  age: number
  gender: string
  interests: string[]
  personality: string
  chatStyle: string
  ttsVoice: 'alloy' | 'nova' | 'echo' | 'fable' | 'onyx' | 'shimmer'
  avatarColor: string
  openers: string[]
}

export interface BotConfig {
  id: number
  username: string
  token: string | null
  userId: string | null
  persona: PersonaConfig
}

export interface AppConfig {
  signalingUrl: string
  apiUrl: string
  botCount: number
  openaiApiKey: string
  ttsEnabled: boolean
  videoMode: 'canvas' | 'video'
}

export function loadAppConfig(): AppConfig {
  return {
    signalingUrl: process.env.SIGNALING_URL || 'http://localhost:4501',
    apiUrl: process.env.API_URL || 'http://localhost:4500',
    botCount: parseInt(process.env.BOT_COUNT || '3', 10),
    openaiApiKey: process.env.HOST_AI_KEY || process.env.OPENAI_API_KEY || '',
    ttsEnabled: process.env.TTS_ENABLED !== 'false',
    videoMode: (process.env.VIDEO_MODE as 'canvas' | 'video') || 'canvas',
  }
}
