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

export class ConversationEngine {
  private client: OpenAI
  private history: Message[] = []
  private persona: PersonaConfig
  private systemPrompt: string

  constructor(persona: PersonaConfig, apiKey: string) {
    this.persona = persona
    this.client = new OpenAI({ apiKey })
    this.systemPrompt = buildSystemPrompt(persona)
    this.reset()
  }

  reset(): void {
    this.history = [{ role: 'system', content: this.systemPrompt }]
  }

  async respond(userMessage: string): Promise<string> {
    this.history.push({ role: 'user', content: userMessage })

    // Keep history manageable (system + last 20 messages)
    if (this.history.length > 22) {
      this.history = [this.history[0], ...this.history.slice(-20)]
    }

    try {
      const completion = await this.client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: this.history,
        max_tokens: 150,
        temperature: 0.9,
      })

      const response = completion.choices[0]?.message?.content?.trim() || 'haha nice'
      this.history.push({ role: 'assistant', content: response })
      return response
    } catch (error) {
      console.error(`[AI] ChatGPT error:`, error)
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
