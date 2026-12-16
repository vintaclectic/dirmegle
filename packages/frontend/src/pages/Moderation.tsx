/**
 * Owner-only report review. The route is public; the API's owner token is the
 * gate. The key arrives in the URL fragment (never sent to a server or logged)
 * and is kept for this browser tab only, same as /growth.
 */
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SEO } from '@/components/SEO'
import { apiUrl } from '@/lib/apiBase'

const TOKEN_KEY = 'dirmegle:ownerToken'
type Action = 'clear' | 'week' | 'ban'
interface Person {
  userId: string
  username: string
  suspendedUntil: string | null
  reports?: number
  people?: number
  items?: { reason: string; details: string | null; at: string }[]
}

function initialToken(): string {
  const fromLink = new URLSearchParams(window.location.hash.slice(1)).get('key')
  if (fromLink) {
    sessionStorage.setItem(TOKEN_KEY, fromLink)
    window.history.replaceState(null, '', window.location.pathname)
    return fromLink
  }
  return sessionStorage.getItem(TOKEN_KEY) ?? ''
}

const held = (until: string | null) =>
  !until ? 'Not paused' : until.startsWith('9999') ? 'Banned' : `Paused until ${new Date(until.replace(' ', 'T') + 'Z').toLocaleString()}`

export function Moderation() {
  const [token, setToken] = useState(initialToken)
  const [input, setInput] = useState('')
  const [data, setData] = useState<{ pending: Person[]; suspended: Person[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/moderation'), { headers: { 'x-owner-token': token } })
      if (res.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY)
        setToken('')
        setError('That key was not accepted.')
        return
      }
      if (!res.ok) throw new Error()
      setData(await res.json())
      setError(null)
    } catch {
      setError('Could not load reports. Try again in a minute.')
    }
  }, [token])

  useEffect(() => {
    if (token) void load()
  }, [token, load])

  const act = async (userId: string, action: Action) => {
    setBusy(userId)
    try {
      const res = await fetch(apiUrl('/moderation/action'), {
        method: 'POST',
        headers: { 'x-owner-token': token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action }),
      })
      if (!res.ok) throw new Error()
      await load()
    } catch {
      setError('That did not save. Try again.')
    } finally {
      setBusy(null)
    }
  }

  if (!token) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-dark-950 px-4">
        <SEO title="Reports" description="Owner only." noindex />
        <form
          className="w-full max-w-sm rounded-2xl border border-dark-700 bg-dark-900 p-6"
          onSubmit={(e) => {
            e.preventDefault()
            sessionStorage.setItem(TOKEN_KEY, input.trim())
            setToken(input.trim())
          }}
        >
          <h1 className="mb-4 text-lg font-semibold text-white">Reports</h1>
          <Input type="password" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Owner key" aria-label="Owner key" />
          <Button type="submit" fullWidth className="mt-3 min-h-[44px]">Open</Button>
          {error && <p role="alert" className="mt-3 text-sm text-rose-400">{error}</p>}
        </form>
      </main>
    )
  }

  const card = (p: Person) => (
    <li key={p.userId} className="rounded-2xl border border-dark-700 bg-dark-900 p-4">
      <p className="break-words font-semibold text-white">{p.username}</p>
      <p className="mt-1 text-sm text-dark-400">
        {p.reports ? `${p.reports} ${p.reports === 1 ? 'report' : 'reports'} from ${p.people} ${p.people === 1 ? 'person' : 'people'} · ` : ''}
        {held(p.suspendedUntil)}
      </p>
      {p.items && (
        <ul className="mt-3 space-y-2">
          {p.items.map((i, n) => (
            <li key={n} className="break-words text-sm text-dark-300">
              <span className="font-medium text-white">{i.reason.replace(/_/g, ' ')}</span>
              {i.details ? `: ${i.details}` : ''}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {p.items && (
          <>
            <Button variant="danger" className="min-h-[44px]" disabled={busy === p.userId} onClick={() => void act(p.userId, 'ban')}>Ban</Button>
            <Button variant="secondary" className="min-h-[44px]" disabled={busy === p.userId} onClick={() => void act(p.userId, 'week')}>Pause a week</Button>
          </>
        )}
        <Button variant="ghost" className="min-h-[44px]" disabled={busy === p.userId} onClick={() => void act(p.userId, 'clear')}>
          {p.items ? 'Did nothing wrong' : 'Let back in'}
        </Button>
      </div>
    </li>
  )

  return (
    <main className="min-h-screen bg-dark-950 px-4 py-8">
      <SEO title="Reports" description="Owner only." noindex />
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold text-white">Reports</h1>
        {error && <p role="alert" className="mt-3 text-sm text-rose-400">{error}</p>}
        {!data && !error && <p className="mt-4 text-dark-400">Loading…</p>}
        {data && (
          <>
            {data.pending.length ? <ul className="mt-6 space-y-4">{data.pending.map(card)}</ul> : <p className="mt-4 text-dark-400">No reports waiting.</p>}
            {data.suspended.length > 0 && (
              <>
                <h2 className="mt-10 text-lg font-semibold text-white">Paused and banned</h2>
                <ul className="mt-4 space-y-4">{data.suspended.map(card)}</ul>
              </>
            )}
          </>
        )}
      </div>
    </main>
  )
}
