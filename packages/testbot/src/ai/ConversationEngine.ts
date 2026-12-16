/**
 * ConversationEngine - ChatGPT integration for intelligent bot responses
 */

import OpenAI from 'openai'
import type { PersonaConfig } from '../bot/BotConfig.js'
import { buildSystemPrompt } from './PersonaManager.js'

interface Message {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/** "are you real", "is this a bot", "r u human": answered here, never by the model. */
const ASKS_IF_REAL =
  /\b(are|r|is|am i|you|u|ur)\b.*\b(real|human|bot|robot|ai|a\.i|person|fake|computer)\b|\b(bot|ai|real|human)\s*\?/i

/** "im 15", "i'm only 14". Ignores "I'm 15 minutes away" and similar. */
const SAYS_UNDER_18 =
  /\b(?:i['’]?m|i am)\s+(?:only\s+|just\s+|actually\s+)?1[0-7]\b(?!\s*(?:min|hour|hr|day|week|month|mile|km|k\b|%|am\b|pm\b|st\b|nd\b|rd\b|th\b|:|\/|\.\d|weeks|lbs|kg))/i

export const asksIfReal = (text: string) => ASKS_IF_REAL.test(text)
export const saysUnder18 = (text: string) => SAYS_UNDER_18.test(text)

/** Keeps one idle tab from running up the AI bill. */
const MAX_REPLIES = 60

export class ConversationEngine {
  private replies = 0
  private client: OpenAI
  private history: Message[] = []
  private persona: PersonaConfig
  private systemPrompt: string

  constructor(persona: PersonaConfig, apiKey: string) {
    this.persona = persona
    // Any OpenAI-compatible service works; see HOST_AI_* in the host .env.
    this.client = new OpenAI({ apiKey: apiKey || 'unset', baseURL: process.env.HOST_AI_BASE_URL || undefined })
    this.systemPrompt = buildSystemPrompt(persona)
    this.reset()
  }

  reset(): void {
    this.replies = 0
    this.history = [{ role: 'system', content: this.systemPrompt }]
  }

  async respond(userMessage: string): Promise<string> {
    if (asksIfReal(userMessage)) {
      return `I'm an AI host, not a person. You'll be matched with real people whenever someone else is here.`
    }
    if (++this.replies > MAX_REPLIES) return `I need a break! Press Skip to look for someone new.`
    this.history.push({ role: 'user', content: userMessage })

    // Keep history manageable (system + last 20 messages)
    if (this.history.length > 22) {
      this.history = [this.history[0], ...this.history.slice(-20)]
    }

    try {
      const completion = await this.client.chat.completions.create({
        model: process.env.HOST_AI_MODEL || 'gpt-4o-mini',
        messages: this.history,
        max_tokens: 300,
        temperature: 0.9,
      })

      const response = completion.choices[0]?.message?.content?.trim() || 'haha nice'
      this.history.push({ role: 'assistant', content: response })
      return response
    } catch (error) {
      console.error('[AI] reply failed:', (error as Error).message)
      // Fallback responses if API fails
      const fallbacks = [
        'haha that\'s cool',
        'oh nice, tell me more',
        'interesting lol',
        'for real?',
        'that\'s wild',
      ]
      const fallback = fallbacks[Math.floor(Math.random() * fallbacks.length)]
      this.history.push({ role: 'assistant', content: fallback })
      return fallback
    }
  }

  generateOpener(): string {
    const openers = this.persona.openers
    const opener = openers[Math.floor(Math.random() * openers.length)]
    return `Hi, I'm ${this.persona.name}, an AI host. I'll keep you company until someone's free. ${opener}`
  }

  /** Simulate human-like typing delay based on message length */
  static getResponseDelay(): number {
    return 800 + Math.random() * 1700 // 800-2500ms
  }
}
