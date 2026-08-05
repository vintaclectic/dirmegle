import { create } from 'zustand'
import { io, Socket } from 'socket.io-client'

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'

interface SocketState {
  socket: Socket | null
  status: ConnectionStatus
  error: string | null
  reconnectAttempts: number

  // Actions
  connect: (token?: string) => void
  disconnect: () => void
  reconnect: () => void
  emit: <T = unknown>(event: string, data?: T) => void
  on: <T = unknown>(event: string, callback: (data: T) => void) => void
  off: (event: string, callback?: (...args: unknown[]) => void) => void
}

// An EMPTY VITE_SOCKET_URL means "same origin" — the single-origin deploy where
// the tunnel serves the page and proxies /socket.io to the signaling server.
// It must NOT collapse to the localhost default: empty is falsy, so a plain
// `||` would ship a production bundle pointing every user at their OWN machine.
// The socket would never connect and the queue would spin forever, while every
// server-side health check reported green. Only an UNDEFINED var (local dev,
// no .env) falls back to localhost.
const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:4501'

export const useSocketStore = create<SocketState>((set, get) => ({
  socket: null,
  status: 'disconnected',
  error: null,
  reconnectAttempts: 0,

  connect: (token) => {
    const { socket: existingSocket } = get()

    // Don't reconnect if already connected
    if (existingSocket?.connected) {
      return
    }

    // Disconnect existing socket if any
    if (existingSocket) {
      existingSocket.disconnect()
    }

    set({ status: 'connecting', error: null })

    const socket = io(SOCKET_URL, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
      auth: token ? { token } : undefined,
      transports: ['websocket', 'polling'],
    })

    socket.on('connect', () => {
      console.log('[Socket] Connected:', socket.id)
      set({ status: 'connected', error: null, reconnectAttempts: 0 })
    })

    socket.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason)
      set({ status: 'disconnected' })
    })

    socket.on('connect_error', (error) => {
      console.error('[Socket] Connection error:', error.message)
      set((state) => ({
        status: 'error',
        error: error.message,
        reconnectAttempts: state.reconnectAttempts + 1,
      }))
    })

    socket.on('reconnect', (attemptNumber) => {
      console.log('[Socket] Reconnected after', attemptNumber, 'attempts')
      set({ status: 'connected', error: null, reconnectAttempts: 0 })
    })

    socket.on('reconnect_attempt', (attemptNumber) => {
      console.log('[Socket] Reconnecting... Attempt:', attemptNumber)
      set({ status: 'connecting', reconnectAttempts: attemptNumber })
    })

    socket.on('reconnect_failed', () => {
      console.error('[Socket] Reconnection failed')
      set({ status: 'error', error: 'Failed to reconnect after multiple attempts' })
    })

    set({ socket })
  },

  disconnect: () => {
    const { socket } = get()
    if (socket) {
      socket.disconnect()
      set({ socket: null, status: 'disconnected', error: null })
    }
  },

  reconnect: () => {
    const { socket } = get()

    // Get the auth token from the current socket if available
    const auth = socket?.auth as { token?: string } | undefined
    const token = auth?.token

    // Force disconnect
    if (socket) {
      socket.removeAllListeners()
      socket.disconnect()
    }

    set({ socket: null, status: 'disconnected', error: null, reconnectAttempts: 0 })

    // Reconnect after a brief delay
    setTimeout(() => {
      get().connect(token)
    }, 100)
  },

  emit: (event, data) => {
    const { socket } = get()
    if (socket?.connected) {
      socket.emit(event, data)
    } else {
      console.warn('[Socket] Cannot emit, not connected')
    }
  },

  on: (event, callback) => {
    const { socket } = get()
    if (socket) {
      socket.on(event, callback)
    }
  },

  off: (event, callback) => {
    const { socket } = get()
    if (socket) {
      if (callback) {
        socket.off(event, callback)
      } else {
        socket.off(event)
      }
    }
  },
}))

export default useSocketStore
