/**
 * Dirmegle Charactoid Bot System
 *
 * AI-powered bots that sit in the matchmaking queue and behave like real users
 * with video (canvas avatar), audio (TTS), and intelligent chat (ChatGPT).
 *
 * Two modes:
 *   host   (default) — demand-driven. Hosts are summoned only when a real user
 *                      would otherwise wait alone, and retire when humans can
 *                      pair with each other. This is what makes "logged in ⇒
 *                      always matched" true without paying for idle bots.
 *   static           — the original fixed pool of BOT_COUNT bots, kept for
 *                      load testing and local development.
 */

import 'dotenv/config'
import { loadAppConfig } from './bot/BotConfig.js'
import { CharactoidBot } from './bot/CharactoidBot.js'
import { HostBotSupervisor, loadSupervisorConfig } from './bot/HostBotSupervisor.js'

async function main() {
  const appConfig = loadAppConfig()

  // Dynamically import @roamhq/wrtc (native module)
  // ESM dynamic import puts CJS exports under .default
  let wrtc: any
  try {
    const wrtcModule = await import('@roamhq/wrtc')
    wrtc = wrtcModule.default || wrtcModule
  } catch (error) {
    console.error('[System] Failed to load @roamhq/wrtc. Make sure it is installed.')
    console.error('[System] Run: npm install @roamhq/wrtc')
    console.error(error)
    process.exit(1)
  }

  // 'host' is the default: never leave a logged-in user waiting alone.
  const mode = (process.env.BOT_MODE || 'host').toLowerCase()

  console.log(`
  ==========================================
   Dirmegle Charactoid Bot System
  ==========================================
   Mode:      ${mode}
   Signaling: ${appConfig.signalingUrl}
   API:       ${appConfig.apiUrl}
   Bot Count: ${mode === 'static' ? appConfig.botCount : 'demand-driven'}
   TTS:       ${appConfig.ttsEnabled ? 'enabled' : 'disabled'}
   Video:     ${appConfig.videoMode}
   OpenAI:    ${appConfig.openaiApiKey ? 'configured' : 'NOT SET'}
  ==========================================
  `)

  if (!appConfig.openaiApiKey) {
    console.warn('[System] WARNING: OPENAI_API_KEY not set. AI responses will use fallbacks.')
  }

  if (mode === 'host') {
    const supervisor = new HostBotSupervisor(appConfig, loadSupervisorConfig(), wrtc)
    supervisor.start()

    const shutdown = () => {
      console.log('\n[System] Shutting down host supervisor...')
      void supervisor.stop().then(() => process.exit(0))
      // Failsafe: never hang the process if a host refuses to close.
      setTimeout(() => process.exit(0), 5000)
    }

    process.on('SIGINT', shutdown)
    process.on('SIGTERM', shutdown)
    return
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
