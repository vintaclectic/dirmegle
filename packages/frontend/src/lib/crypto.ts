/**
 * DTS||PES Phase 2 - E2EE Signaling Crypto Module
 *
 * Uses libsodium (NaCl crypto_box) for end-to-end encryption of
 * WebRTC signaling messages. The server relays encrypted blobs
 * without being able to read SDP offers/answers or ICE candidates.
 *
 * Crypto stack:
 * - Key Exchange: Curve25519 (ECDH)
 * - Encryption: XSalsa20-Poly1305 (crypto_box_easy)
 * - Key Lifecycle: Ephemeral keypairs per match (forward secrecy)
 */

import sodium from 'libsodium-wrappers'

let sodiumReady = false

/**
 * Initialize libsodium. Must be called before any crypto operations.
 * Safe to call multiple times.
 */
export async function initCrypto(): Promise<void> {
  if (sodiumReady) return
  await sodium.ready
  sodiumReady = true
  console.log('[E2EE] libsodium initialized')
}

/**
 * Generate an ephemeral Curve25519 keypair for a match session.
 * Both the public and private keys are returned as Uint8Arrays.
 */
export function generateKeyPair(): {
  publicKey: Uint8Array
  privateKey: Uint8Array
} {
  if (!sodiumReady) throw new Error('libsodium not initialized')
  const kp = sodium.crypto_box_keypair()
  return { publicKey: kp.publicKey, privateKey: kp.privateKey }
}

/**
 * Encrypt a signaling message (SDP or ICE candidate) using
 * crypto_box_easy (XSalsa20-Poly1305 authenticated encryption).
 *
 * @param message - The plaintext object to encrypt (will be JSON-serialized)
 * @param recipientPublicKey - The peer's Curve25519 public key
 * @param senderPrivateKey - Our Curve25519 private key
 * @returns Encrypted payload with ciphertext, nonce, and sender public key
 */
export function encryptSignaling(
  message: unknown,
  recipientPublicKey: Uint8Array,
  senderPrivateKey: Uint8Array
): { ciphertext: Uint8Array; nonce: Uint8Array; publicKey: Uint8Array } {
  if (!sodiumReady) throw new Error('libsodium not initialized')

  const plaintext = sodium.from_string(JSON.stringify(message))
  const nonce = sodium.randombytes_buf(sodium.crypto_box_NONCEBYTES)

  const ciphertext = sodium.crypto_box_easy(
    plaintext,
    nonce,
    recipientPublicKey,
    senderPrivateKey
  )

  // Derive our public key from the private key for the payload
  const publicKey = sodium.crypto_scalarmult_base(senderPrivateKey)

  return { ciphertext, nonce, publicKey }
}

/**
 * Decrypt a signaling message received from a peer.
 *
 * @param ciphertext - The encrypted data
 * @param nonce - The nonce used during encryption
 * @param senderPublicKey - The sender's Curve25519 public key
 * @param recipientPrivateKey - Our Curve25519 private key
 * @returns The decrypted object, or null if decryption fails
 */
export function decryptSignaling(
  ciphertext: Uint8Array,
  nonce: Uint8Array,
  senderPublicKey: Uint8Array,
  recipientPrivateKey: Uint8Array
): unknown | null {
  if (!sodiumReady) throw new Error('libsodium not initialized')

  try {
    const plaintext = sodium.crypto_box_open_easy(
      ciphertext,
      nonce,
      senderPublicKey,
      recipientPrivateKey
    )
    return JSON.parse(sodium.to_string(plaintext))
  } catch (err) {
    console.error('[E2EE] Decryption failed:', err)
    return null
  }
}

/**
 * Encode an encrypted payload to base64 strings for JSON transport.
 */
export function encodePayload(payload: {
  ciphertext: Uint8Array
  nonce: Uint8Array
  publicKey: Uint8Array
}): { ciphertext: string; nonce: string; publicKey: string } {
  return {
    ciphertext: sodium.to_base64(payload.ciphertext, sodium.base64_variants.ORIGINAL),
    nonce: sodium.to_base64(payload.nonce, sodium.base64_variants.ORIGINAL),
    publicKey: sodium.to_base64(payload.publicKey, sodium.base64_variants.ORIGINAL),
  }
}

/**
 * Decode a base64-encoded payload back to Uint8Arrays.
 */
export function decodePayload(payload: {
  ciphertext: string
  nonce: string
  publicKey: string
}): { ciphertext: Uint8Array; nonce: Uint8Array; publicKey: Uint8Array } {
  return {
    ciphertext: sodium.from_base64(payload.ciphertext, sodium.base64_variants.ORIGINAL),
    nonce: sodium.from_base64(payload.nonce, sodium.base64_variants.ORIGINAL),
    publicKey: sodium.from_base64(payload.publicKey, sodium.base64_variants.ORIGINAL),
  }
}

/**
 * Encode a public key to base64 for transport.
 */
export function publicKeyToBase64(key: Uint8Array): string {
  return sodium.to_base64(key, sodium.base64_variants.ORIGINAL)
}

/**
 * Decode a base64 public key.
 */
export function publicKeyFromBase64(b64: string): Uint8Array {
  return sodium.from_base64(b64, sodium.base64_variants.ORIGINAL)
}

/**
 * Securely wipe a keypair from memory.
 * Note: JavaScript GC makes true zeroing unreliable, but this is
 * a best-effort approach.
 */
export function destroyKeyPair(keyPair: {
  publicKey: Uint8Array
  privateKey: Uint8Array
}): void {
  try {
    sodium.memzero(keyPair.privateKey)
    sodium.memzero(keyPair.publicKey)
  } catch {
    // memzero may fail on already-collected arrays
  }
}
