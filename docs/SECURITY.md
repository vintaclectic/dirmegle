# Dirmegle Security & Privacy Documentation

## DTS||PES - DirMegle Total Security & Privacy Encryption System

DTS||PES is Dirmegle's comprehensive, multi-layered security architecture providing end-to-end encryption, IP anonymization, blind signature karma, and user-configurable privacy controls.

## Architecture Overview

```
Phase 1: Privacy Utilities (Fingerprint resistance, metadata stripping)
Phase 2: E2EE Signaling (Curve25519 ECDH + XSalsa20-Poly1305)
Phase 3: E2EE Chat (Simplified Double Ratchet with forward secrecy)
Phase 4: Blind Signature Karma (Unlinkable anonymous token redemption)
Phase 5: TURN Relay + Privacy UI (IP anonymization + user controls)
```

## Phase 1 - Privacy Utilities

Basic privacy primitives used throughout the application.

- **Fingerprint resistance**: Minimizes browser fingerprinting surface
- **Metadata stripping**: Removes identifying metadata from shared content
- **Shared types**: `EncryptedPayload`, `EncryptedSignalingMessage`, `KeyExchangeMessage` in `packages/shared/src/types/socket.ts`

## Phase 2 - E2EE Signaling

**File**: `packages/frontend/src/lib/crypto.ts`

End-to-end encryption for WebRTC signaling messages (offers, answers, ICE candidates) using libsodium.

### Cryptographic Primitives
- **Key Exchange**: Curve25519 ECDH (Elliptic Curve Diffie-Hellman)
- **Encryption**: XSalsa20-Poly1305 (authenticated encryption)
- **Nonce**: 24-byte random per message
- **Library**: `libsodium-wrappers` (NaCl)

### Key Functions
| Function | Purpose |
|----------|---------|
| `initCrypto()` | Initialize libsodium WASM |
| `generateKeyPair()` | Generate Curve25519 keypair |
| `encryptSignaling(message, theirPubKey, mySecretKey)` | Encrypt signaling data |
| `decryptSignaling(encrypted, theirPubKey, mySecretKey)` | Decrypt signaling data |
| `publicKeyToBase64(key)` / `publicKeyFromBase64(b64)` | Key serialization |
| `destroyKeyPair(keyPair)` | Securely wipe keys from memory |

### Flow
```
User A                          User B
  |-- generateKeyPair() -------->|
  |<-------- generateKeyPair() --|
  |                               |
  |-- publicKey (via signaling) ->|
  |<-- publicKey (via signaling) -|
  |                               |
  |== ECDH shared secret ==       |== ECDH shared secret ==
  |                               |
  |-- encryptSignaling(offer) --->|
  |<-- encryptSignaling(answer) --|
  |-- encryptSignaling(ICE) ----->|
```

## Phase 3 - E2EE Chat (Forward Secrecy)

**Files**:
- `packages/frontend/src/lib/chatCrypto.ts` - Core crypto module
- `packages/frontend/src/hooks/useChatEncryption.ts` - React hook

### Design
Simplified Double Ratchet protocol providing forward secrecy:

- **Key Derivation**: `crypto_kdf_derive_from_key` for chain ratcheting
- **Message Encryption**: `crypto_secretbox_easy` (XSalsa20-Poly1305)
- **Forward Secrecy**: Per-message key derivation with immediate wipe via `sodium.memzero()`
- **Out-of-order tolerance**: Cached skipped message keys (max 256)

### Key Functions
| Function | Purpose |
|----------|---------|
| `initChatSession(sharedSecret)` | Initialize ratchet state |
| `generateKeyPair()` | Curve25519 keypair for ECDH |
| `deriveSharedSecret(myKey, theirPubKey)` | ECDH shared secret |
| `encrypt(session, plaintext)` | Encrypt + ratchet forward |
| `decrypt(session, ciphertext, nonce, counter)` | Decrypt + verify counter |

### Message Format
```typescript
interface EncryptedChatMessage {
  encrypted: true
  nonce: string        // Base64 encoded
  counter: number      // Message sequence number
  content: string      // Base64 ciphertext
}
```

### UI Indicators
- **Shield banner**: Shows E2EE status in chat panel (ShieldCheck = active, ShieldAlert = inactive)
- **Lock icon**: Per-message indicator showing encryption status
- **Error state**: Decryption failures display graceful error message

## Phase 4 - Blind Signature Karma

**Files**:
- `packages/frontend/src/lib/blindSignature.ts` - Client-side token management
- `packages/api/src/routes/karma-blind.ts` - Server-side signing/verification
- `packages/frontend/src/hooks/useKarmaRedemption.ts` - Redemption hook

### Purpose
Anonymous karma token issuance and redemption. The server signs blinded tokens so it cannot link issuance to redemption, preserving user privacy while preventing double-spending.

### Protocol
```
1. Client generates random token
2. Client blinds token with random blinding factor
3. Client sends blinded token to server (POST /api/karma/blind/issue)
4. Server signs blinded token with HMAC-SHA256
5. Client unblinds the signature
6. Later: Client redeems token + unblinded signature (POST /api/karma/blind/redeem)
7. Server verifies signature, checks double-spend table, credits karma
```

### API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/karma/blind/public-key` | Get server's public signing key |
| `POST` | `/api/karma/blind/issue` | Issue a blind-signed karma token |
| `POST` | `/api/karma/blind/redeem` | Redeem a token for karma/XP |
| `GET` | `/api/karma/blind/balance` | Get user's blind karma balance |

### Security Properties
- **Unlinkability**: Server cannot link issuance to redemption
- **Double-spend prevention**: `blind_karma_tokens` table tracks redeemed tokens
- **Rate limiting**: 10 issuances per hour per session
- **Token storage**: Encrypted localStorage via `KarmaTokenStore`

## Phase 5 - TURN Relay & Privacy Controls

**Files**:
- `packages/frontend/src/stores/privacyStore.ts` - Privacy settings store
- `packages/frontend/src/components/PrivacySettingsModal.tsx` - Settings UI
- `packages/frontend/src/components/match/PrivacyShieldIndicator.tsx` - Status indicator
- `packages/frontend/src/hooks/useWebRTC.ts` - ICE filtering + relay enforcement

### Privacy Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `relayOnlyMode` | `false` | Force all traffic through TURN relay servers |
| `blockWebRTCIPLeak` | `true` | Filter host/srflx ICE candidates, only forward relay |
| `encryptSignaling` | `true` | E2EE for WebRTC signaling messages |
| `encryptChat` | `true` | E2EE for text chat messages |
| `anonymousMode` | `false` | Use anonymous handle instead of username |

### Privacy Levels

| Level | Conditions | Shield Color |
|-------|-----------|--------------|
| **Maximum** | Relay-only + all encryption + anonymous | Green (emerald) |
| **Enhanced** | Encryption enabled + IP leak blocking | Yellow (gold) |
| **Standard** | Default settings | Gray |

### ICE Candidate Filtering
When `blockWebRTCIPLeak` is enabled, the WebRTC hook filters outgoing ICE candidates:
- **Blocked**: `host` (local IP), `srflx` (STUN-discovered public IP)
- **Allowed**: `relay` (TURN server IP only)

### TURN Relay Mode
When `relayOnlyMode` is enabled:
- `RTCPeerConnection` configuration sets `iceTransportPolicy: 'relay'`
- All media routes through TURN servers
- Peers never discover each other's real IP address
- Adds 50-150ms latency in exchange for IP anonymity

## Build Configuration

### libsodium + Vite/Rollup

libsodium-wrappers requires special build handling for both dev (esbuild) and production (Rollup) modes:

1. **Module resolution**: `libsodium-wrappers` ESM imports `./libsodium.mjs` which is in the separate `libsodium` package. Both esbuild and Rollup need a custom resolver.
2. **Top-level await**: `libsodium.mjs` uses top-level await. Both `esbuild.target` and `build.target` must be set to `'esnext'`.

```typescript
// vite.config.ts
const libsodiumESM = path.resolve(__dirname, '../../node_modules/libsodium/dist/modules-esm/libsodium.mjs')

// Vite plugin for Rollup (build) and Vite module resolution (dev serve)
function resolveSodium() {
  return {
    name: 'resolve-libsodium',
    enforce: 'pre' as const,
    resolveId(source, importer) {
      if (source === './libsodium.mjs' && importer?.includes('libsodium-wrappers')) {
        return { id: libsodiumESM, external: false }
      }
      return null
    }
  }
}

export default defineConfig({
  plugins: [react(), resolveSodium()],
  esbuild: { target: 'esnext' },             // Dev mode: top-level await
  build: { target: 'esnext' },               // Prod mode: top-level await
  optimizeDeps: {
    include: ['libsodium-wrappers'],
    esbuildOptions: {
      target: 'esnext',                       // optimizeDeps pre-bundling
      plugins: [{
        name: 'resolve-libsodium-esbuild',
        setup(build) {
          build.onResolve({ filter: /^\.\/libsodium\.mjs$/ }, (args) => {
            if (args.importer.includes('libsodium-wrappers')) {
              return { path: libsodiumESM }
            }
            return null
          })
        }
      }]
    }
  }
})
```

This same configuration must be applied to any package that imports libsodium-wrappers (frontend, mobile).

## Persistence

Privacy settings persist to `localStorage` under key `dirmegle-privacy` via Zustand's `persist` middleware. Crypto keys are ephemeral and destroyed when matches end.

## Threat Model

| Threat | Mitigation |
|--------|------------|
| Signaling MITM | Phase 2 E2EE (Curve25519 + XSalsa20-Poly1305) |
| Chat eavesdropping | Phase 3 Double Ratchet with forward secrecy |
| IP address leaking | Phase 5 ICE filtering + TURN relay mode |
| Karma tracking | Phase 4 Blind signatures (unlinkable tokens) |
| Key compromise | Forward secrecy - past messages remain secure |
| Replay attacks | Nonce per message, counter-based ordering |
| Double-spend karma | Server-side token tracking in SQLite |
