import { useEffect, useCallback, useRef } from 'react'
import { useSocketStore } from '@/stores/socketStore'
import { useAuthStore } from '@/stores/authStore'

export function useSocket() {
  const { socket, status, error, connect, disconnect, emit, on, off } = useSocketStore()
  const { token, isAuthenticated } = useAuthStore()
  const hasConnected = useRef(false)

  // Connect on mount if authenticated
  useEffect(() => {
    if (isAuthenticated && token && !hasConnected.current) {
      hasConnected.current = true
      connect(token)
    }

    return () => {
      // Don't disconnect on unmount - let the store manage the connection
    }
  }, [isAuthenticated, token, connect])

  // Subscribe to an event
  const subscribe = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (event: string, callback: (data: any) => void) => {
      on(event, callback)
      return () => off(event, callback as any)
    },
    [on, off]
  )

  // Emit with acknowledgement
  const emitWithAck = useCallback(
    <T = unknown, R = unknown>(event: string, data?: T): Promise<R> => {
      return new Promise((resolve, reject) => {
        if (!socket?.connected) {
          reject(new Error('Socket not connected'))
          return
        }

        const timeout = setTimeout(() => {
          reject(new Error('Socket emit timeout'))
        }, 10000)

        socket.emit(event, data, (response: R) => {
          clearTimeout(timeout)
          resolve(response)
        })
      })
    },
    [socket]
  )

  return {
    socket,
    status,
    error,
    isConnected: status === 'connected',
    isConnecting: status === 'connecting',
    connect,
    disconnect,
    emit,
    emitWithAck,
    subscribe,
    on,
    off,
  }
}

export default useSocket
