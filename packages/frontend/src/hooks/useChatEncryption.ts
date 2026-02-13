/**
 * DTS||PES Phase 3 - useChatEncryption hook
 *
 * Manages the E2EE chat crypto session lifecycle during a match.
 * Handles key exchange, encryption/decryption of messages, and
 * cleanup when the match ends.
 *
 * Integration flow:
 * 1. When a match starts, generate a keypair and broadcast our public key
 * 2. When we receive the remote party's public key, derive shared secret
 * 3. Initialize the ratchet session from the shared secret
 * 4. All subsequent messages are encrypted/decrypted through the session
 * 5. When the match ends, destroy the session and wipe all keys
 */

import { useState, useCallback, useRef, useEffect } from 'react'
import {
  generateKeyPair,
  deriveSharedSecret,
  initChatSession,
  toBase64,
  fromBase64,
  ensureSodium,
  type ChatCryptoSession,
  type EncryptedChatMessage,
} from '@/lib/chatCrypto'

export interface UseChatEncryptionOptions {
  /** Current match ID -- triggers key exchange when set */
  matchId: string | null
  /** Our user ID */
  userId: string | undefined
  /** Function to broadcast a data-channel message to all peers */
  broadcastMessage: (message: unknown) => void
  /** Function to subscribe to data-channel messages from peers */
  onDataMessage?: (handler: (fromUserId: string, data: any) => void) => void
}

export interface UseChatEncryptionReturn {
  /** Whether E2EE is active (key exchange completed) */
  e2eeActive: boolean
  /** Whether key exchange is in progress */
  keyExchangePending: boolean
  /** Encrypt a plaintext message. Returns null if E2EE is not active. */
  encryptMessage: (plaintext: string) => EncryptedChatMessage | null
  /** Decrypt an incoming encrypted message. Returns plaintext or throws. */
  decryptMessage: (msg: EncryptedChatMessage) => string | null
  /** Destroy the session (call on match end) */
  destroySession: () => void
  /** Handle an incoming key exchange message from a peer */
  handleKeyExchange: (fromUserId: string, publicKeyB64: string) => Promise<void>
  /** Initiate key exchange by broadcasting our public key */
  initiateKeyExchange: () => Promise<void>
}

export function useChatEncryption({
  matchId,
  userId,
  broadcastMessage,
}: UseChatEncryptionOptions): UseChatEncryptionReturn {
  const [e2eeActive, setE2eeActive] = useState(false)
  const [keyExchangePending, setKeyExchangePending] = useState(false)

  // Refs for mutable crypto state that should not trigger re-renders
  const sessionRef = useRef<ChatCryptoSession | null>(null)
  const keyPairRef = useRef<{
    publicKey: Uint8Array
    privateKey: Uint8Array
  } | null>(null)
  const publicKeyB64Ref = useRef<string | null>(null)
  const remotePublicKeyRef = useRef<Uint8Array | null>(null)
  const initializingRef = useRef(false)

  /**
   * Generate our keypair and broadcast the public key to peers.
   */
  const initiateKeyExchange = useCallback(async () => {
    if (initializingRef.current || sessionRef.current) return
    initializingRef.current = true

    try {
      await ensureSodium()

      const keyPair = await generateKeyPair()
      keyPairRef.current = keyPair
      const pubB64 = await toBase64(keyPair.publicKey)
      publicKeyB64Ref.current = pubB64

      setKeyExchangePending(true)

      // Broadcast our public key via the data channel
      broadcastMessage({
        type: 'e2ee:pubkey',
        publicKey: pubB64,
        userId,
      })

      console.log('[E2EE] Key exchange initiated, public key broadcast')
    } catch (err) {
      console.error('[E2EE] Failed to initiate key exchange:', err)
    } finally {
      initializingRef.current = false
    }
  }, [broadcastMessage, userId])

  /**
   * Handle receiving a peer's public key. Derive shared secret and
   * initialise the ratchet session.
   */
  const handleKeyExchange = useCallback(
    async (fromUserId: string, publicKeyB64: string) => {
      // Don't process our own key
      if (fromUserId === userId) return

      // Already have a session
      if (sessionRef.current) {
        console.log('[E2EE] Session already active, ignoring duplicate key exchange')
        return
      }

      try {
        await ensureSodium()

        const remotePublicKey = await fromBase64(publicKeyB64)
        remotePublicKeyRef.current = remotePublicKey

        // If we haven't generated our keypair yet, do it now and broadcast
        if (!keyPairRef.current) {
          await initiateKeyExchange()
        }

        const ourKeyPair = keyPairRef.current
        if (!ourKeyPair) {
          console.error('[E2EE] No local keypair available')
          return
        }

        // Derive shared secret via ECDH
        const sharedSecret = await deriveSharedSecret(
          ourKeyPair.privateKey,
          remotePublicKey
        )

        // Initialise the ratchet session
        const session = await initChatSession(sharedSecret)
        sessionRef.current = session

        // Wipe the shared secret -- the session has its own derived keys
        // (sodium.memzero called inside initChatSession already)

        setE2eeActive(true)
        setKeyExchangePending(false)

        console.log(
          `[E2EE] Session established with peer ${fromUserId}. Forward secrecy active.`
        )
      } catch (err) {
        console.error('[E2EE] Key exchange failed:', err)
        setKeyExchangePending(false)
      }
    },
    [userId, initiateKeyExchange]
  )

  /**
   * Encrypt a plaintext message using the active ratchet session.
   * Returns null if E2EE is not active (caller should fall back to plaintext).
   */
  const encryptMessage = useCallback(
    (plaintext: string): EncryptedChatMessage | null => {
      const session = sessionRef.current
      if (!session || !session.isActive()) {
        return null
      }

      try {
        return session.encrypt(plaintext)
      } catch (err) {
        console.error('[E2EE] Encryption failed:', err)
        return null
      }
    },
    []
  )

  /**
   * Decrypt an incoming encrypted message.
   * Returns null if decryption fails.
   */
  const decryptMessage = useCallback(
    (msg: EncryptedChatMessage): string | null => {
      const session = sessionRef.current
      if (!session || !session.isActive()) {
        console.warn('[E2EE] Cannot decrypt -- no active session')
        return null
      }

      try {
        return session.decrypt(msg)
      } catch (err) {
        console.error('[E2EE] Decryption failed:', err)
        return null
      }
    },
    []
  )

  /**
   * Destroy the crypto session and wipe all key material.
   */
  const destroySession = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.destroy()
      sessionRef.current = null
    }

    // Wipe keypair (best-effort in JS -- GC will handle the rest)
    if (keyPairRef.current) {
      try {
        // Attempt to zero the private key buffer
        import('libsodium-wrappers').then((sodium) => {
          if (keyPairRef.current?.privateKey) {
            sodium.default.memzero(keyPairRef.current.privateKey)
          }
          keyPairRef.current = null
        }).catch(() => {
          // Best effort -- GC will handle it
          keyPairRef.current = null
        })
      } catch {
        keyPairRef.current = null
      }
    }

    publicKeyB64Ref.current = null
    remotePublicKeyRef.current = null
    initializingRef.current = false

    setE2eeActive(false)
    setKeyExchangePending(false)

    console.log('[E2EE] Session destroyed, all keys wiped')
  }, [])

  // Auto-initiate key exchange when a match starts
  useEffect(() => {
    if (matchId && userId) {
      // Small delay to ensure data channels are ready
      const timer = setTimeout(() => {
        initiateKeyExchange()
      }, 2000)
      return () => clearTimeout(timer)
    }
  }, [matchId, userId, initiateKeyExchange])

  // Destroy session when match ends
  useEffect(() => {
    if (!matchId) {
      destroySession()
    }
  }, [matchId, destroySession])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      destroySession()
    }
  }, [destroySession])

  return {
    e2eeActive,
    keyExchangePending,
    encryptMessage,
    decryptMessage,
    destroySession,
    handleKeyExchange,
    initiateKeyExchange,
  }
}

export default useChatEncryption
