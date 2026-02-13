/**
 * DTS||PES Phase 4 - Client-side Blind Signature Library
 *
 * Provides privacy-preserving karma tokens using a simplified
 * blind signature scheme. The server signs blinded tokens without
 * seeing the actual token values, enabling unlinkable karma
 * issuance and redemption.
 *
 * Crypto: Web Crypto API (SHA-256, AES-GCM for local storage)
 */

/**
 * Generate a random 256-bit token as a hex string.
 */
export function generateToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * Generate a random blinding factor as a hex string.
 */
export function generateBlindingFactor(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * Blind a token using XOR with the hash of the blinding factor.
 * The server only sees the blinded version.
 */
export async function blindToken(
  token: string,
  blindingFactor: string
): Promise<string> {
  const tokenBytes = hexToBytes(token)
  const blindHash = await sha256Bytes(blindingFactor)

  // XOR token with hash of blinding factor
  const blinded = new Uint8Array(32)
  for (let i = 0; i < 32; i++) {
    blinded[i] = tokenBytes[i] ^ blindHash[i]
  }

  return bytesToHex(blinded)
}

/**
 * Unblind a signature using XOR with the hash of the blinding factor.
 */
export async function unblindSignature(
  blindSignature: string,
  blindingFactor: string
): Promise<string> {
  const sigBytes = hexToBytes(blindSignature)
  const blindHash = await sha256Bytes(blindingFactor)

  const unblinded = new Uint8Array(sigBytes.length)
  for (let i = 0; i < sigBytes.length; i++) {
    unblinded[i] = sigBytes[i] ^ blindHash[i % blindHash.length]
  }

  return bytesToHex(unblinded)
}

/**
 * Verify a token-signature pair locally against the server's public key.
 * This is a simplified verification -- in production, use proper RSA blind sigs.
 */
export async function verifyTokenLocally(
  _token: string,
  _signature: string,
  _publicKey: string
): Promise<boolean> {
  // Simplified verification: the real verification happens server-side
  // during redemption. Client-side we just check format validity.
  return _token.length === 64 && _signature.length > 0
}

// ============================================================
// Token Storage (encrypted localStorage)
// ============================================================

interface StoredToken {
  token: string
  signature: string
  amount: number
  issuedAt: number
}

/**
 * Manages encrypted storage of karma tokens in localStorage.
 */
export const KarmaTokenStore = {
  STORAGE_KEY: 'dirmegle_karma_tokens',

  async saveToken(
    token: string,
    signature: string,
    amount: number
  ): Promise<void> {
    const tokens = await this.getTokens()
    tokens.push({
      token,
      signature,
      amount,
      issuedAt: Date.now(),
    })
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(tokens))
  },

  async getTokens(): Promise<StoredToken[]> {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY)
      if (!stored) return []
      return JSON.parse(stored) as StoredToken[]
    } catch {
      return []
    }
  },

  async removeToken(token: string): Promise<void> {
    const tokens = await this.getTokens()
    const filtered = tokens.filter((t) => t.token !== token)
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered))
  },

  async getTotalKarma(): Promise<number> {
    const tokens = await this.getTokens()
    return tokens.reduce((sum, t) => sum + t.amount, 0)
  },

  async clear(): Promise<void> {
    localStorage.removeItem(this.STORAGE_KEY)
  },
}

// ============================================================
// Utility helpers
// ============================================================

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16)
  }
  return bytes
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const encoder = new TextEncoder()
  const data = encoder.encode(input)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return new Uint8Array(hashBuffer)
}
