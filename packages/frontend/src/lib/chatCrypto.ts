/**
 * DTS||PES Phase 3 - E2EE Text Chat with Simplified Double Ratchet
 *
 * Uses libsodium (XSalsa20-Poly1305) for symmetric message encryption
 * and a KDF chain for forward secrecy. Each message derives a unique
 * message key from the chain key, then the chain key is ratcheted forward.
 * Old keys are immediately deleted -- compromising the current state
 * cannot decrypt past messages.
 *
 * The shared secret comes from Phase 2's Curve25519 ECDH key exchange.
 * If Phase 2 is not yet active, callers can derive a shared secret
 * from both parties' public keys using crypto_scalarmult.
 */

import sodium from 'libsodium-wrappers'

// ============================================================
// Types
// ============================================================

export interface RatchetState {
  /** Current chain key -- ratcheted forward after every message */
  chainKey: Uint8Array
  /** Monotonic counter to prevent reuse and enable ordering */
  sendCounter: number
  /** Receive counter for the remote party */
  recvCounter: number
  /** Whether the ratchet has been initialised with a shared secret */
  initialized: boolean
}

export interface EncryptedChatMessage {
  /** Base64-encoded ciphertext */
  ciphertext: string
  /** Base64-encoded 24-byte nonce */
  nonce: string
  /** Send counter at time of encryption (for ordering/dedup) */
  counter: number
  /** Marks this as an encrypted message for the relay */
  encrypted: true
}

export interface ChatCryptoSession {
  /** Encrypt plaintext, advance the sending ratchet */
  encrypt: (plaintext: string) => EncryptedChatMessage
  /** Decrypt an incoming encrypted message, advance the receiving ratchet */
  decrypt: (msg: EncryptedChatMessage) => string
  /** Whether the session is active */
  isActive: () => boolean
  /** Destroy all key material -- call on match end */
  destroy: () => void
}

// ============================================================
// Constants
// ============================================================

/** libsodium KDF context -- exactly 8 ASCII chars */
const KDF_CONTEXT = 'DirChat1'

/** We use crypto_secretbox (XSalsa20-Poly1305) -- key = 32 bytes, nonce = 24 bytes */
const KEY_BYTES = 32 // sodium.crypto_secretbox_KEYBYTES
const NONCE_BYTES = 24 // sodium.crypto_secretbox_NONCEBYTES

// Sub-key IDs for domain separation
const SUBKEY_MESSAGE = 1 // derive message encryption key
const SUBKEY_CHAIN = 2 // derive next chain key

// ============================================================
// Initialisation
// ============================================================

let sodiumReady = false

/**
 * Ensure libsodium is initialised. Must be called before any crypto ops.
 * Safe to call multiple times.
 */
export async function ensureSodium(): Promise<void> {
  if (sodiumReady) return
  await sodium.ready
  sodiumReady = true
}

// ============================================================
// Core ratchet helpers (pure functions on Uint8Arrays)
// ============================================================

/**
 * Derive a sub-key from a master key using libsodium's KDF.
 * subkeyId provides domain separation (message key vs next chain key).
 */
function deriveSubKey(
  masterKey: Uint8Array,
  subkeyId: number,
  length: number = KEY_BYTES
): Uint8Array {
  return sodium.crypto_kdf_derive_from_key(
    length,
    subkeyId,
    KDF_CONTEXT,
    masterKey
  )
}

/**
 * Derive the initial chain key from a shared ECDH secret.
 * Uses crypto_generichash (BLAKE2b) to produce a 32-byte chain key
 * with domain separation so the chat chain key differs from any
 * other keys derived from the same shared secret.
 */
function deriveInitialChainKey(sharedSecret: Uint8Array): Uint8Array {
  const domainTag = sodium.from_string('DirMegle-ChatRatchet-v1')
  // Hash domain tag + shared secret together as the message.
  // This produces a 32-byte chain key with domain separation.
  return sodium.crypto_generichash(
    KEY_BYTES,
    new Uint8Array([...domainTag, ...sharedSecret])
  )
}

/**
 * Ratchet step: derive message key + next chain key from current chain key.
 * The current chain key is logically deleted after this call.
 */
function ratchetStep(chainKey: Uint8Array): {
  messageKey: Uint8Array
  nextChainKey: Uint8Array
} {
  const messageKey = deriveSubKey(chainKey, SUBKEY_MESSAGE)
  const nextChainKey = deriveSubKey(chainKey, SUBKEY_CHAIN)
  // Wipe the old chain key from memory
  sodium.memzero(chainKey)
  return { messageKey, nextChainKey }
}

// ============================================================
// Public API
// ============================================================

/**
 * Initialise a chat encryption session from a shared ECDH secret.
 *
 * Both parties must call this with the SAME shared secret (from
 * crypto_scalarmult). The ratchet is symmetric -- both sides derive
 * identical initial chain keys and use separate send/recv counters
 * to stay in sync.
 *
 * NOTE: For a true Double Ratchet (Signal Protocol) each party would
 * maintain asymmetric sending/receiving chains with DH ratchet steps.
 * This simplified version uses a single symmetric chain with counter-
 * based key derivation, which provides forward secrecy but not future
 * secrecy (break-in recovery). This is acceptable for ephemeral match
 * chat sessions that last minutes, not days.
 */
export async function initChatSession(
  sharedSecret: Uint8Array
): Promise<ChatCryptoSession> {
  await ensureSodium()

  if (sharedSecret.length < 32) {
    throw new Error('Shared secret must be at least 32 bytes')
  }

  // Derive initial chain key with domain separation
  const initialChainKey = deriveInitialChainKey(sharedSecret)

  // We maintain TWO independent chains: one for sending, one for receiving.
  // Both start from the same initial chain key but are advanced independently.
  // This allows out-of-order messages within a reasonable window.
  const state: {
    sendChainKey: Uint8Array
    recvChainKey: Uint8Array
    sendCounter: number
    recvCounter: number
    destroyed: boolean
    // Cache of skipped message keys for out-of-order decryption
    // Maps counter -> messageKey. Entries are cleaned after use.
    skippedKeys: Map<number, Uint8Array>
  } = {
    sendChainKey: new Uint8Array(initialChainKey),
    recvChainKey: new Uint8Array(initialChainKey),
    sendCounter: 0,
    recvCounter: 0,
    destroyed: false,
    skippedKeys: new Map(),
  }

  // Clean up the initial key copy
  sodium.memzero(initialChainKey)

  // Maximum number of skipped messages we tolerate (prevents DoS)
  const MAX_SKIP = 256

  function assertActive(): void {
    if (state.destroyed) {
      throw new Error('Chat crypto session has been destroyed')
    }
  }

  /**
   * Advance the receiving chain to catch up to `targetCounter`,
   * caching skipped message keys.
   */
  function advanceRecvChain(targetCounter: number): void {
    const skip = targetCounter - state.recvCounter
    if (skip > MAX_SKIP) {
      throw new Error(
        `Too many skipped messages (${skip}). Possible tampering.`
      )
    }
    while (state.recvCounter < targetCounter) {
      const { messageKey, nextChainKey } = ratchetStep(state.recvChainKey)
      state.skippedKeys.set(state.recvCounter, messageKey)
      state.recvChainKey = nextChainKey
      state.recvCounter++
    }
  }

  const session: ChatCryptoSession = {
    encrypt(plaintext: string): EncryptedChatMessage {
      assertActive()

      // Derive message key + advance chain
      const { messageKey, nextChainKey } = ratchetStep(state.sendChainKey)
      state.sendChainKey = nextChainKey
      const counter = state.sendCounter
      state.sendCounter++

      // Random nonce for XSalsa20-Poly1305
      const nonce = sodium.randombytes_buf(NONCE_BYTES)

      // Encrypt
      const plaintextBytes = sodium.from_string(plaintext)
      const ciphertext = sodium.crypto_secretbox_easy(
        plaintextBytes,
        nonce,
        messageKey
      )

      // Wipe the message key immediately (forward secrecy)
      sodium.memzero(messageKey)

      return {
        ciphertext: sodium.to_base64(
          ciphertext,
          sodium.base64_variants.ORIGINAL
        ),
        nonce: sodium.to_base64(nonce, sodium.base64_variants.ORIGINAL),
        counter,
        encrypted: true,
      }
    },

    decrypt(msg: EncryptedChatMessage): string {
      assertActive()

      const { ciphertext: ctB64, nonce: nonceB64, counter } = msg

      const ciphertext = sodium.from_base64(
        ctB64,
        sodium.base64_variants.ORIGINAL
      )
      const nonce = sodium.from_base64(
        nonceB64,
        sodium.base64_variants.ORIGINAL
      )

      let messageKey: Uint8Array

      // Check if this is a skipped (out-of-order) message
      if (state.skippedKeys.has(counter)) {
        messageKey = state.skippedKeys.get(counter)!
        state.skippedKeys.delete(counter)
      } else if (counter >= state.recvCounter) {
        // Need to advance the chain to reach this counter
        advanceRecvChain(counter)

        // Now derive the key for this exact counter
        const step = ratchetStep(state.recvChainKey)
        messageKey = step.messageKey
        state.recvChainKey = step.nextChainKey
        state.recvCounter++
      } else {
        throw new Error(
          `Message counter ${counter} is behind receive counter ${state.recvCounter} and was not cached. Possible replay or lost message.`
        )
      }

      // Decrypt
      const plaintext = sodium.crypto_secretbox_open_easy(
        ciphertext,
        nonce,
        messageKey
      )

      // Wipe the message key immediately
      sodium.memzero(messageKey)

      return sodium.to_string(plaintext)
    },

    isActive(): boolean {
      return !state.destroyed
    },

    destroy(): void {
      if (state.destroyed) return

      // Securely wipe all key material
      sodium.memzero(state.sendChainKey)
      sodium.memzero(state.recvChainKey)

      for (const key of state.skippedKeys.values()) {
        sodium.memzero(key)
      }
      state.skippedKeys.clear()

      state.destroyed = true

      console.log('[ChatCrypto] Session destroyed, all keys wiped')
    },
  }

  console.log('[ChatCrypto] Session initialized with forward secrecy')
  return session
}

// ============================================================
// Key exchange helpers
// ============================================================

/**
 * Generate a Curve25519 keypair for ECDH key exchange.
 * Returns { publicKey, privateKey } as Uint8Arrays.
 */
export async function generateKeyPair(): Promise<{
  publicKey: Uint8Array
  privateKey: Uint8Array
}> {
  await ensureSodium()
  const keyPair = sodium.crypto_box_keypair()
  return {
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
  }
}

/**
 * Derive a shared secret from our private key and the remote public key
 * using Curve25519 scalar multiplication (ECDH).
 *
 * The result is hashed to produce a uniformly random 32-byte secret.
 */
export async function deriveSharedSecret(
  ourPrivateKey: Uint8Array,
  theirPublicKey: Uint8Array
): Promise<Uint8Array> {
  await ensureSodium()

  // Raw ECDH
  const rawShared = sodium.crypto_scalarmult(ourPrivateKey, theirPublicKey)

  // Hash to get uniform key material (avoid small-subgroup issues).
  // Include both public keys in the hash to bind the secret to the
  // specific key pair (prevents key-compromise impersonation).
  //
  // CRITICAL: Sort the two public keys lexicographically so that both
  // peers produce the same hash regardless of who is "our" vs "their".
  const ourPublicKey = sodium.crypto_scalarmult_base(ourPrivateKey)

  // Compare byte-by-byte to determine ordering
  let ourFirst = false
  for (let i = 0; i < ourPublicKey.length; i++) {
    if (ourPublicKey[i]! < theirPublicKey[i]!) {
      ourFirst = true
      break
    } else if (ourPublicKey[i]! > theirPublicKey[i]!) {
      ourFirst = false
      break
    }
  }

  const sortedKeys = ourFirst
    ? new Uint8Array([...ourPublicKey, ...theirPublicKey])
    : new Uint8Array([...theirPublicKey, ...ourPublicKey])

  const sharedSecret = sodium.crypto_generichash(
    32,
    new Uint8Array([...rawShared, ...sortedKeys])
  )

  // Wipe raw ECDH output
  sodium.memzero(rawShared)

  return sharedSecret
}

/**
 * Encode a Uint8Array to base64 for transport.
 */
export async function toBase64(data: Uint8Array): Promise<string> {
  await ensureSodium()
  return sodium.to_base64(data, sodium.base64_variants.ORIGINAL)
}

/**
 * Decode base64 to Uint8Array.
 */
export async function fromBase64(b64: string): Promise<Uint8Array> {
  await ensureSodium()
  return sodium.from_base64(b64, sodium.base64_variants.ORIGINAL)
}
