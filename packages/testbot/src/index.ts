/**
 * Dirmegle Charactoid Bot System
 *
 * AI-powered bots that sit in the matchmaking queue and behave like real users
 * with video (canvas avatar), audio (TTS), and intelligent chat (ChatGPT).
 */

import { loadAppConfig } from './bot/BotConfig.js'
import { CharactoidBot } from './bot/CharactoidBot.js'

async function main() {
  const appConfig = loadAppConfig()

  // Dynamically import @roamhq/wrtc (native module)
  let wrtc: typeof import('@roamhq/wrtc')
  try {
    wrtc = await import('@roamhq/wrtc')
  } catch (error) {
    console.error('[System] Failed to load @roamhq/wrtc. Make sure it is installed.')
    console.error('[System] Run: npm install @roamhq/wrtc')
    console.error(error)
    process.exit(1)
  }

  console.log(`
  ==========================================
   Dirmegle Charactoid Bot System
  ==========================================
   Signaling: ${appConfig.signalingUrl}
   API:       ${appConfig.apiUrl}
   Bot Count: ${appConfig.botCount}
   TTS:       ${appConfig.ttsEnabled ? 'enabled' : 'disabled'}
   Video:     ${appConfig.videoMode}
   OpenAI:    ${appConfig.openaiApiKey ? 'configured' : 'NOT SET'}
  ==========================================
  `)

  if (!appConfig.openaiApiKey) {
    console.warn('[System] WARNING: OPENAI_API_KEY not set. AI responses will use fallbacks.')
  }

  const bots: CharactoidBot[] = []

  for (let i = 1; i <= appConfig.botCount; i++) {
    const bot = new CharactoidBot(i, appConfig, wrtc)
    bots.push(bot)
    await bot.start()

    // Stagger bot starts
    if (i < appConfig.botCount) {
      await new Promise(resolve => setTimeout(resolve, 1000))
    }
  }

  console.log(`\n[System] All ${appConfig.botCount} Charactoid bot(s) started. Press Ctrl+C to stop.\n`)

  const shutdown = () => {
    console.log('\n[System] Shutting down bots...')
    bots.forEach(bot => bot.stop())
    setTimeout(() => process.exit(0), 1000)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch(console.error)
