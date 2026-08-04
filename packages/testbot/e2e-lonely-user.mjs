/**
 * E2E: the "never wait alone" guarantee.
 *
 * Registers ONE real user, joins the solo queue with nobody else around, and
 * asserts a match arrives. Without the host-bot supervisor running this MUST
 * time out (solo needs 2 humans) — that is the defect the supervisor fixes.
 *
 * Usage:
 *   node e2e-lonely-user.mjs            # expect a match (supervisor running)
 *   node e2e-lonely-user.mjs --expect-none   # expect NO match (baseline)
 */

import { io } from 'socket.io-client'

const API = process.env.API_URL || 'http://localhost:4500'
const SIGNALING = process.env.SIGNALING_URL || 'http://localhost:4501'
const MODE = process.env.E2E_MODE || 'solo'
const TIMEOUT_MS = parseInt(process.env.E2E_TIMEOUT_MS || '45000', 10)
const EXPECT_NONE = process.argv.includes('--expect-none')

const stamp = Date.now().toString().slice(-9)
const user = {
  username: `e2e${stamp}`,
  email: `e2e${stamp}@dirmegle.test`,
  password: 'E2etestPass1',
  sex: 'male',
  country: 'United States',
  countryCode: 'US',
}

async function register() {
  const res = await fetch(`${API}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(user),
  })
  const data = await res.json()
  if (!data?.success || !data?.data?.token) {
    throw new Error(`register failed: ${JSON.stringify(data?.error ?? data)}`)
  }
  return data.data.token
}

function waitForMatch(token) {
  return new Promise((resolve) => {
    const socket = io(SIGNALING, {
      auth: { token },
      transports: ['websocket', 'polling'],
    })

    const finish = (result) => {
      try { socket.close() } catch {}
      resolve(result)
    }

    const timer = setTimeout(() => finish({ matched: false, reason: 'timeout' }), TIMEOUT_MS)

    socket.on('connect', () => {
      console.log(`[e2e] connected as ${user.username}; joining "${MODE}" queue ALONE`)
      setTimeout(() => {
        socket.emit('matchmaking:join', { mode: MODE, interests: ['music'], vibe: 'casual' })
      }, 500)
    })

    socket.on('matchmaking:searching', (d) =>
      console.log(`[e2e] queued, position ${d?.queuePosition}`)
    )
    socket.on('matchmaking:error', (d) =>
      console.error(`[e2e] matchmaking error: ${d?.code} ${d?.message}`)
    )
    socket.on('connect_error', (e) => console.error(`[e2e] connect_error: ${e.message}`))

    socket.on('matchmaking:found', (d) => {
      clearTimeout(timer)
      console.log(`[e2e] MATCH FOUND matchId=${d?.matchId}`)
      finish({ matched: true, matchId: d?.matchId })
    })
  })
}

const token = await register()
console.log(`[e2e] registered ${user.username}`)
const result = await waitForMatch(token)

const pass = EXPECT_NONE ? !result.matched : result.matched
console.log(
  `\n[e2e] ${pass ? 'PASS' : 'FAIL'} — expected ${EXPECT_NONE ? 'NO match' : 'a match'}, got ${
    result.matched ? 'a match' : `none (${result.reason})`
  }`
)
process.exit(pass ? 0 : 1)
