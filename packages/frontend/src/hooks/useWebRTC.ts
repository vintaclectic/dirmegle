/**
 * useWebRTC - Revolutionary P2P Video Streaming Hook
 *
 * Features:
 * - Auto-connects to all participants when match starts
 * - Perfect negotiation pattern for glare-free connections
 * - Automatic ICE restart on connection failure
 * - Connection quality monitoring
 * - Data channel for low-latency messaging
 * - Seamless stream integration with match store
 */

import { useState, useCallback, useRef, useEffect } from 'react'
import { useSocket } from './useSocket'
import { useMatchStore } from '@/stores/matchStore'
import { useAuthStore } from '@/stores/authStore'
import { usePrivacyStore } from '@/stores/privacyStore'

/**
 * Fallback ICE servers — STUN only, plus the public openrelay demo TURN.
 *
 * These are the LAST resort, used only if /api/ice is unreachable. The demo
 * TURN is shared and heavily rate-limited, so it is not something to rely on:
 * real TURN credentials are minted per-user by the API (see routes/ice.ts) and
 * expire, because a permanent credential shipped in a JS bundle is an open
 * relay anyone can run their traffic through on our bill.
 */
const FALLBACK_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
]

/**
 * Server-issued ICE servers, cached at module scope.
 *
 * Peer connections are created synchronously deep inside signalling
 * callbacks, so this is refreshed in the background and read synchronously —
 * turning the whole connection path async to await a fetch would risk missing
 * an offer. Until the first refresh lands we use the fallback list, which is
 * good enough for the majority of users (plain NAT needs only STUN).
 */
let cachedIceServers: RTCIceServer[] = FALLBACK_ICE_SERVERS
let turnAvailable = false
let iceRefreshAt = 0

/** Refetch credentials if we've never fetched or they're near expiry. */
export async function refreshIceServers(force = false): Promise<void> {
  if (!force && Date.now() < iceRefreshAt) return

  try {
    const { iceApi } = await import('@/lib/api')
    const config = await iceApi.getServers()

    if (Array.isArray(config.iceServers) && config.iceServers.length > 0) {
      cachedIceServers = config.iceServers as RTCIceServer[]
      turnAvailable = Boolean(config.turnAvailable)
      // Renew at half the TTL so a credential never expires mid-call.
      const ttlMs = (config.ttl ?? 3600) * 1000
      iceRefreshAt = Date.now() + ttlMs / 2
    }
  } catch {
    // Offline or logged out — keep the fallback and retry in a minute rather
    // than hammering a failing endpoint on every connection attempt.
    iceRefreshAt = Date.now() + 60_000
  }
}

/** True when real TURN is configured; relay-only mode depends on it. */
export function isTurnAvailable(): boolean {
  return turnAvailable
}

/**
 * Build RTCConfiguration based on privacy settings.
 *
 * In relay-only mode, or while hiding IPs with a relay available, sets
 * iceTransportPolicy to 'relay'
 * which forces ALL media through TURN servers so peers never see
 * each other's real IP addresses via ICE candidates.
 */
function buildRTCConfig(relayOnly: boolean): RTCConfiguration {
  return {
    iceServers: cachedIceServers,
    iceTransportPolicy: relayOnly ? 'relay' : 'all',
    iceCandidatePoolSize: 10,
    bundlePolicy: 'max-bundle',
    rtcpMuxPolicy: 'require',
  }
}

/**
 * Determine whether an ICE candidate should be sent to the remote peer
 * based on the current privacy settings.
 *
 * When blockWebRTCIPLeak is true, only relay candidates are forwarded.
 * Host and srflx (server-reflexive) candidates contain the user's real
 * IP address and are filtered out.
 */
function shouldSendCandidate(
  candidate: RTCIceCandidate,
  blockIPLeak: boolean
): boolean {
  if (!blockIPLeak) return true

  // Parse candidate type from the candidate string
  // Format: "candidate:... typ <type> ..."
  const candidateStr = candidate.candidate
  if (!candidateStr) return true // End-of-candidates signal, always send

  // Extract the candidate type
  const typeMatch = candidateStr.match(/typ\s+(host|srflx|prflx|relay)/)
  if (!typeMatch) return true // Cannot parse, allow through

  const candidateType = typeMatch[1]

  // Only allow relay candidates when blocking IP leaks
  if (candidateType === 'relay') {
    return true
  }

  console.log(`[WebRTC] Privacy: Filtering ${candidateType} ICE candidate (IP leak protection)`)
  return false
}

/**
 * Global pre-acquired stream storage.
 * When MediaPermissionPrompt acquires a stream, it stores it here via setPreAcquiredStream().
 * When useWebRTC.initializeMedia() runs, it checks here first and reuses the stream
 * instead of calling getUserMedia() again. This prevents the camera from turning off
 * between the Lobby prompt and Match page mount.
 *
 * Note: We do NOT null-out on read because React StrictMode double-mounts components,
 * and the first mount's cleanup (disconnectAll) kills the stream. The second mount
 * needs to call getUserMedia() fresh since the pre-acquired stream's tracks are stopped.
 * We clear it after successful consumption (tracks confirmed alive).
 */
let preAcquiredStream: MediaStream | null = null

export function setPreAcquiredStream(stream: MediaStream | null): void {
  preAcquiredStream = stream
}

function consumePreAcquiredStream(): MediaStream | null {
  const stream = preAcquiredStream
  if (!stream) return null
  // Only consume if tracks are still alive
  const alive = stream.getTracks().length > 0 &&
    stream.getTracks().every(t => t.readyState === 'live')
  if (alive) {
    preAcquiredStream = null // Consumed successfully
    return stream
  }
  // Stream is dead (StrictMode cleanup killed it) — clear and return null
  preAcquiredStream = null
  return null
}

// Media constraints for optimal quality
const MEDIA_CONSTRAINTS: MediaStreamConstraints = {
  video: {
    width: { ideal: 1280, max: 1920 },
    height: { ideal: 720, max: 1080 },
    frameRate: { ideal: 30, max: 60 },
    facingMode: 'user',
  },
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    sampleRate: 48000,
  },
}

export interface PeerConnection {
  odificuserId: string
  username: string
  connection: RTCPeerConnection
  stream: MediaStream | null
  dataChannel: RTCDataChannel | null
  isConnected: boolean
  connectionState: RTCPeerConnectionState
  iceConnectionState: RTCIceConnectionState
}

export type ConnectionQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'disconnected'

export interface UseWebRTCOptions {
  autoConnect?: boolean
  /** Callback for custom data channel messages (e2ee, etc.) */
  onDataMessage?: (fromUserId: string, data: any) => void
}

export type MediaPermissionState = 'prompt' | 'granted' | 'denied' | 'error'

export interface UseWebRTCReturn {
  // State
  peers: Map<string, PeerConnection>
  localStream: MediaStream | null
  remoteStreams: Map<string, MediaStream>
  remoteScreenStreams: Map<string, MediaStream>
  isConnecting: boolean
  connectionQuality: ConnectionQuality
  error: Error | null
  mediaPermission: MediaPermissionState

  // Actions
  initializeMedia: (constraints?: MediaStreamConstraints) => Promise<MediaStream | null>
  requestMediaPermissions: () => Promise<MediaPermissionState>
  connectToPeer: (odificuserId: string) => Promise<void>
  connectToAll: () => Promise<void>
  disconnectFromPeer: (odificuserId: string) => void
  disconnectAll: () => void

  // Media controls
  toggleAudio: () => void
  toggleVideo: () => void
  replaceTrack: (oldTrack: MediaStreamTrack, newTrack: MediaStreamTrack) => void
  switchDevice: (kind: 'audioinput' | 'videoinput', deviceId: string) => Promise<void>

  // Screen sharing
  startScreenShare: (screenStream: MediaStream) => void
  stopScreenShare: () => void

  // Data channel
  sendMessage: (odificuserId: string, message: unknown) => void
  broadcastMessage: (message: unknown) => void
}

export function useWebRTC(options: UseWebRTCOptions = {}): UseWebRTCReturn {
  const { autoConnect = true, onDataMessage: externalDataHandler } = options

  // State
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map())
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<Map<string, MediaStream>>(new Map())
  const [isConnecting, setIsConnecting] = useState(false)
  const [connectionQuality, setConnectionQuality] = useState<ConnectionQuality>('good')
  const [error, setError] = useState<Error | null>(null)
  const [mediaPermission, setMediaPermission] = useState<MediaPermissionState>('prompt')

  // Refs for mutable state that doesn't trigger re-renders
  const peersRef = useRef<Map<string, PeerConnection>>(new Map())
  const localStreamRef = useRef<MediaStream | null>(null)
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map())
  const makingOfferRef = useRef<Set<string>>(new Set())
  const connectionInitiatedRef = useRef<Set<string>>(new Set())
  // Guard against double media initialization
  const mediaInitializingRef = useRef(false)
  // Track screen share senders per peer so we can remove them later
  const screenSendersRef = useRef<Map<string, RTCRtpSender>>(new Map())
  // Track which peers are currently screen sharing (set via data channel messages)
  const peerScreenSharingRef = useRef<Set<string>>(new Set())
  // Track the known camera stream ID per peer so we can distinguish screen share tracks
  const peerCameraStreamIdRef = useRef<Map<string, string>>(new Map())

  // Hooks
  const { emit, subscribe, isConnected: socketConnected } = useSocket()
  const { matchId, participants, updateParticipant } = useMatchStore()
  const { user } = useAuthStore()
  const { relayOnlyMode, blockWebRTCIPLeak } = usePrivacyStore()

  // Force re-render of peers
  const [, forceUpdate] = useState({})
  const updatePeers = useCallback(() => forceUpdate({}), [])

  // Fetch real TURN credentials as soon as the hook mounts, well before the
  // first peer connection is built, so relay is available the moment it's
  // needed. Re-runs when the user changes because credentials are user-scoped.
  useEffect(() => {
    if (!user) return
    void refreshIceServers()
  }, [user])

  // Check if local stream is still alive (all tracks are live)
  const isStreamAlive = useCallback((stream: MediaStream | null): boolean => {
    if (!stream) return false
    const tracks = stream.getTracks()
    return tracks.length > 0 && tracks.every(t => t.readyState === 'live')
  }, [])

  // Request media permissions and initialize local stream.
  // Will not re-acquire if a live stream already exists (unless force=true).
  const initializeMedia = useCallback(async (
    constraints: MediaStreamConstraints = MEDIA_CONSTRAINTS
  ): Promise<MediaStream | null> => {
    // If a live stream already exists, reuse it
    if (isStreamAlive(localStreamRef.current)) {
      console.log('[WebRTC] Media stream already alive, reusing')
      return localStreamRef.current
    }

    // Guard against concurrent initialization calls
    if (mediaInitializingRef.current) {
      console.log('[WebRTC] Media initialization already in progress, waiting...')
      // Wait for the in-progress initialization to finish
      await new Promise<void>(resolve => {
        const check = setInterval(() => {
          if (!mediaInitializingRef.current) {
            clearInterval(check)
            resolve()
          }
        }, 100)
        // Safety timeout
        setTimeout(() => { clearInterval(check); resolve() }, 5000)
      })
      return localStreamRef.current
    }

    mediaInitializingRef.current = true

    try {
      console.log('[WebRTC] Initializing media stream')

      // Stop existing dead stream if any
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => {
          if (track.readyState === 'live') track.stop()
        })
      }

      // Check for pre-acquired stream from MediaPermissionPrompt (Lobby → Match handoff)
      const preAcquired = consumePreAcquiredStream()

      const stream = preAcquired
        ? preAcquired
        : await navigator.mediaDevices.getUserMedia(constraints)

      if (preAcquired) {
        console.log('[WebRTC] Reusing pre-acquired stream from MediaPermissionPrompt')
      }

      localStreamRef.current = stream
      setLocalStream(stream)
      setError(null)
      setMediaPermission('granted')

      console.log('[WebRTC] Media stream initialized:', {
        videoTracks: stream.getVideoTracks().length,
        audioTracks: stream.getAudioTracks().length,
      })

      return stream
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to access media devices')
      console.error('[WebRTC] Media initialization error:', error)
      setError(error)

      // Determine permission state from error
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        setMediaPermission('denied')
      } else {
        setMediaPermission('error')
      }

      return null
    } finally {
      mediaInitializingRef.current = false
    }
  }, [isStreamAlive])

  // Request media permissions and initialize the stream.
  // Also adds tracks to any existing peer connections (for mid-match enable).
  const requestMediaPermissions = useCallback(async (): Promise<MediaPermissionState> => {
    try {
      // Actually request getUserMedia to trigger the browser permission prompt
      const stream = await navigator.mediaDevices.getUserMedia(MEDIA_CONSTRAINTS)

      // Stop any existing dead stream
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(t => { if (t.readyState === 'live') t.stop() })
      }

      // Store the stream
      localStreamRef.current = stream
      setLocalStream(stream)
      setMediaPermission('granted')
      setError(null)

      // Add tracks to any existing peer connections (mid-match camera enable)
      peersRef.current.forEach((peer) => {
        const senders = peer.connection.getSenders()
        stream.getTracks().forEach((track) => {
          const existingSender = senders.find(s => s.track?.kind === track.kind)
          if (!existingSender) {
            console.log(`[WebRTC] Adding ${track.kind} track to existing peer ${peer.username}`)
            peer.connection.addTrack(track, stream)
          } else if (!existingSender.track || existingSender.track.readyState !== 'live') {
            console.log(`[WebRTC] Replacing dead ${track.kind} track on peer ${peer.username}`)
            existingSender.replaceTrack(track)
          }
        })
      })

      return 'granted'
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to access media devices')
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        setMediaPermission('denied')
        return 'denied'
      }
      setMediaPermission('error')
      return 'error'
    }
  }, [])

  // Create peer connection with all the bells and whistles
  const createPeerConnection = useCallback((odificuserId: string, username: string): RTCPeerConnection => {
    console.log(`[WebRTC] Creating peer connection for ${username} (${odificuserId})`)
    console.log(`[WebRTC] Privacy settings: relayOnly=${relayOnlyMode}, blockIPLeak=${blockWebRTCIPLeak}`)

    const rtcConfig = buildRTCConfig(relayOnlyMode || (blockWebRTCIPLeak && turnAvailable))
    const pc = new RTCPeerConnection(rtcConfig)

    // Create peer entry
    const peer: PeerConnection = {
      odificuserId,
      username,
      connection: pc,
      stream: null,
      dataChannel: null,
      isConnected: false,
      connectionState: pc.connectionState,
      iceConnectionState: pc.iceConnectionState,
    }

    // ICE candidate handler - send to peer via signaling
    // Applies privacy filtering to prevent IP address leaks
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        // Apply ICE candidate filtering based on privacy settings
        if (!shouldSendCandidate(event.candidate, blockWebRTCIPLeak)) {
          return // Candidate filtered out for privacy
        }

        console.log(`[WebRTC] Sending ICE candidate to ${username}`)
        emit('webrtc:ice-candidate', {
          targetUserId: odificuserId,
          candidate: event.candidate.toJSON(),
        })
      }
    }

    // ICE gathering state
    pc.onicegatheringstatechange = () => {
      console.log(`[WebRTC] ICE gathering state for ${username}: ${pc.iceGatheringState}`)
    }

    // ICE connection state - handle reconnection
    pc.oniceconnectionstatechange = () => {
      console.log(`[WebRTC] ICE connection state for ${username}: ${pc.iceConnectionState}`)

      peer.iceConnectionState = pc.iceConnectionState

      switch (pc.iceConnectionState) {
        case 'connected':
        case 'completed':
          peer.isConnected = true
          setConnectionQuality('good')
          break
        case 'disconnected':
          peer.isConnected = false
          setConnectionQuality('poor')
          // Try to restart ICE
          console.log(`[WebRTC] Attempting ICE restart for ${username}`)
          pc.restartIce()
          break
        case 'failed':
          peer.isConnected = false
          setConnectionQuality('disconnected')
          // Attempt full reconnection
          console.log(`[WebRTC] ICE failed for ${username}, attempting reconnection`)
          setTimeout(() => {
            if (peersRef.current.has(odificuserId)) {
              disconnectFromPeer(odificuserId)
              connectToPeer(odificuserId)
            }
          }, 2000)
          break
        case 'closed':
          peer.isConnected = false
          break
      }

      updatePeers()
    }

    // Connection state changes
    pc.onconnectionstatechange = () => {
      console.log(`[WebRTC] Connection state for ${username}: ${pc.connectionState}`)
      peer.connectionState = pc.connectionState

      if (pc.connectionState === 'connected') {
        setIsConnecting(false)
        peer.isConnected = true
        monitorConnectionQuality(pc)
      } else if (pc.connectionState === 'failed') {
        peer.isConnected = false
      }

      updatePeers()
    }

    // Incoming tracks - this is where the magic happens!
    pc.ontrack = (event) => {
      console.log(`[WebRTC] Received ${event.track.kind} track from ${username}`)

      // Use the stream from event.streams, or create one from the track (fallback for peers
      // that call addTrack without a MediaStream, e.g. Node.js bots)
      let remoteStream = event.streams[0]
      if (!remoteStream) {
        console.warn(`[WebRTC] No stream in ontrack event from ${username}, creating from track`)
        if (peer.stream) {
          peer.stream.addTrack(event.track)
          remoteStream = peer.stream
        } else {
          remoteStream = new MediaStream([event.track])
        }
      }

      // Determine if this track belongs to a screen share or the camera.
      // A peer's first video stream is their camera. If they are flagged as
      // screen sharing (via data channel screen:start) and we receive a stream
      // with a *different* ID from their known camera stream, it is the screen share.
      const knownCameraStreamId = peerCameraStreamIdRef.current.get(odificuserId)
      const isScreenShareTrack =
        event.track.kind === 'video' &&
        peerScreenSharingRef.current.has(odificuserId) &&
        knownCameraStreamId != null &&
        remoteStream.id !== knownCameraStreamId

      if (isScreenShareTrack) {
        // This is a screen share track — route to remoteScreenStreams
        console.log(`[WebRTC] Screen share track detected from ${username} (stream ${remoteStream.id})`)

        setRemoteScreenStreams(prev => {
          const next = new Map(prev)
          next.set(odificuserId, remoteStream!)
          return next
        })

        // Handle screen share track ending
        event.track.onended = () => {
          console.log(`[WebRTC] Screen share track ended from ${username}`)
          peerScreenSharingRef.current.delete(odificuserId)
          setRemoteScreenStreams(prev => {
            const next = new Map(prev)
            next.delete(odificuserId)
            return next
          })
        }

        return // Do not update the main camera stream
      }

      // This is a camera track — store the stream ID for future reference
      if (event.track.kind === 'video' && !knownCameraStreamId) {
        peerCameraStreamIdRef.current.set(odificuserId, remoteStream.id)
      }

      peer.stream = remoteStream

      // Update remote streams state
      setRemoteStreams(prev => {
        const next = new Map(prev)
        next.set(odificuserId, remoteStream!)
        return next
      })

      // Update participant in match store with stream
      updateParticipant(odificuserId, { stream: remoteStream } as any)

      console.log(`[WebRTC] Remote stream set for ${username}:`, {
        videoTracks: remoteStream.getVideoTracks().length,
        audioTracks: remoteStream.getAudioTracks().length,
      })

      // Handle track ending
      event.track.onended = () => {
        console.log(`[WebRTC] ${event.track.kind} track ended from ${username}`)
      }

      event.track.onmute = () => {
        console.log(`[WebRTC] ${event.track.kind} track muted from ${username}`)
        if (event.track.kind === 'audio') {
          updateParticipant(odificuserId, { isMuted: true })
        } else {
          updateParticipant(odificuserId, { isVideoOff: true })
        }
      }

      event.track.onunmute = () => {
        console.log(`[WebRTC] ${event.track.kind} track unmuted from ${username}`)
        if (event.track.kind === 'audio') {
          updateParticipant(odificuserId, { isMuted: false })
        } else {
          updateParticipant(odificuserId, { isVideoOff: false })
        }
      }
    }

    // Negotiation needed - using perfect negotiation pattern
    pc.onnegotiationneeded = async () => {
      console.log(`[WebRTC] Negotiation needed for ${username}`)

      if (makingOfferRef.current.has(odificuserId)) {
        console.log(`[WebRTC] Already making offer to ${username}, skipping`)
        return
      }

      try {
        makingOfferRef.current.add(odificuserId)

        const offer = await pc.createOffer()

        // Check if we're still in stable state
        if (pc.signalingState !== 'stable') {
          console.log(`[WebRTC] Signaling state changed during offer creation for ${username}`)
          return
        }

        await pc.setLocalDescription(offer)

        console.log(`[WebRTC] Sending offer to ${username}`)
        emit('webrtc:offer', {
          targetUserId: odificuserId,
          sdp: pc.localDescription,
        })
      } catch (err) {
        console.error(`[WebRTC] Error during negotiation with ${username}:`, err)
      } finally {
        makingOfferRef.current.delete(odificuserId)
      }
    }

    // Create data channel for messaging
    const dataChannel = pc.createDataChannel('dirmegle-data', {
      ordered: true,
      maxRetransmits: 3,
    })

    dataChannel.onopen = () => {
      console.log(`[WebRTC] Data channel open with ${username}`)
      peer.dataChannel = dataChannel
    }

    dataChannel.onclose = () => {
      console.log(`[WebRTC] Data channel closed with ${username}`)
    }

    dataChannel.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        handleDataMessage(odificuserId, data)
      } catch {
        console.log(`[WebRTC] Non-JSON message from ${username}:`, event.data)
      }
    }

    // Handle incoming data channels
    pc.ondatachannel = (event) => {
      console.log(`[WebRTC] Incoming data channel from ${username}`)
      const channel = event.channel

      channel.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data)
          handleDataMessage(odificuserId, data)
        } catch {
          console.log(`[WebRTC] Non-JSON message from ${username}:`, e.data)
        }
      }

      peer.dataChannel = channel
    }

    peersRef.current.set(odificuserId, peer)
    updatePeers()

    return pc
  }, [emit, updateParticipant, updatePeers, relayOnlyMode, blockWebRTCIPLeak])

  // Handle data channel messages
  const handleDataMessage = useCallback((fromUserId: string, data: any) => {
    console.log(`[WebRTC] Data message from ${fromUserId}:`, data.type)

    switch (data.type) {
      case 'chat':
        // Plaintext chat -- forward to external handler for display
        externalDataHandler?.(fromUserId, data)
        break
      case 'chat:encrypted':
        // E2EE encrypted chat -- forward to external handler for decryption
        externalDataHandler?.(fromUserId, data)
        break
      case 'e2ee:pubkey':
        // E2EE key exchange -- forward to external handler
        externalDataHandler?.(fromUserId, data)
        break
      case 'mute':
        updateParticipant(fromUserId, { isMuted: data.muted })
        break
      case 'video':
        updateParticipant(fromUserId, { isVideoOff: data.videoOff })
        break
      case 'speaking':
        updateParticipant(fromUserId, { isSpeaking: data.speaking })
        break
      case 'screen:start':
        // Remote peer started screen sharing — flag them so the next incoming
        // video track from a new stream is routed to remoteScreenStreams
        console.log(`[WebRTC] Peer ${fromUserId} started screen sharing`)
        peerScreenSharingRef.current.add(fromUserId)
        break
      case 'screen:stop':
        // Remote peer stopped screen sharing — clean up
        console.log(`[WebRTC] Peer ${fromUserId} stopped screen sharing`)
        peerScreenSharingRef.current.delete(fromUserId)
        setRemoteScreenStreams(prev => {
          const next = new Map(prev)
          next.delete(fromUserId)
          return next
        })
        break
      case 'reaction':
        // Handle reactions
        break
      default:
        // Forward unknown message types to external handler
        externalDataHandler?.(fromUserId, data)
        break
    }
  }, [updateParticipant, externalDataHandler])

  // Monitor connection quality
  const monitorConnectionQuality = useCallback(async (pc: RTCPeerConnection) => {
    try {
      const stats = await pc.getStats()
      let rtt = 0
      let packetsLost = 0
      let packetsReceived = 1

      stats.forEach((report) => {
        if (report.type === 'candidate-pair' && report.state === 'succeeded') {
          rtt = report.currentRoundTripTime * 1000 || 0 // Convert to ms
        }
        if (report.type === 'inbound-rtp' && report.kind === 'video') {
          packetsLost = report.packetsLost || 0
          packetsReceived = report.packetsReceived || 1
        }
      })

      const lossRate = packetsLost / (packetsLost + packetsReceived)

      if (rtt < 100 && lossRate < 0.01) {
        setConnectionQuality('excellent')
      } else if (rtt < 200 && lossRate < 0.03) {
        setConnectionQuality('good')
      } else if (rtt < 400 && lossRate < 0.1) {
        setConnectionQuality('fair')
      } else {
        setConnectionQuality('poor')
      }
    } catch (err) {
      // Stats not available yet
    }
  }, [])

  // Connect to a specific peer
  const connectToPeer = useCallback(async (odificuserId: string): Promise<void> => {
    await refreshIceServers()
    if (!localStreamRef.current) {
      console.warn('[WebRTC] No local stream, initializing media first')
      await initializeMedia()
    }

    if (!localStreamRef.current) {
      console.warn('[WebRTC] Camera/mic unavailable — proceeding in receive-only mode')
    }

    // Find participant info
    const participant = participants.find(p =>
      p.odificuserId === odificuserId || p.id === odificuserId
    )
    const username = participant?.username || odificuserId

    // Check if already connecting/connected
    if (connectionInitiatedRef.current.has(odificuserId)) {
      console.log(`[WebRTC] Connection already initiated to ${username}`)
      return
    }

    connectionInitiatedRef.current.add(odificuserId)
    setIsConnecting(true)
    setError(null)

    try {
      console.log(`[WebRTC] Initiating connection to ${username}`)

      // Get or create peer connection
      let peer = peersRef.current.get(odificuserId)
      let pc: RTCPeerConnection

      if (peer) {
        pc = peer.connection
      } else {
        pc = createPeerConnection(odificuserId, username)
        peer = peersRef.current.get(odificuserId)!
      }

      // Add local tracks (if available — skip in receive-only mode)
      if (localStreamRef.current) {
        const existingSenders = pc.getSenders()
        localStreamRef.current.getTracks().forEach((track) => {
          const existingSender = existingSenders.find(s => s.track?.kind === track.kind)
          if (!existingSender) {
            console.log(`[WebRTC] Adding ${track.kind} track to connection`)
            pc.addTrack(track, localStreamRef.current!)
          } else if (existingSender.track !== track) {
            console.log(`[WebRTC] Replacing ${track.kind} track`)
            existingSender.replaceTrack(track)
          }
        })
      }

      // Create and send offer
      makingOfferRef.current.add(odificuserId)

      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      })

      await pc.setLocalDescription(offer)

      console.log(`[WebRTC] Sending offer to ${username}`)
      emit('webrtc:offer', {
        targetUserId: odificuserId,
        sdp: pc.localDescription,
      })

    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to connect to peer')
      console.error(`[WebRTC] Connection error to ${odificuserId}:`, error)
      setError(error)
      connectionInitiatedRef.current.delete(odificuserId)
      throw error
    } finally {
      makingOfferRef.current.delete(odificuserId)
    }
  }, [participants, initializeMedia, createPeerConnection, emit])

  // Connect to all participants
  const connectToAll = useCallback(async (): Promise<void> => {
    console.log('[WebRTC] Connecting to all participants:', participants.length)
    console.log('[WebRTC] Current user ID:', user?.id)
    console.log('[WebRTC] Participants:', participants.map(p => ({
      id: p.id,
      odificuserId: p.odificuserId,
      username: p.username,
    })))

    let connectAttempts = 0

    for (const participant of participants) {
      const odificuserId = participant.odificuserId || participant.id

      console.log(`[WebRTC] Checking participant ${participant.username}: odificuserId=${odificuserId}, myId=${user?.id}`)

      // Don't connect to self
      if (odificuserId === user?.id) {
        console.log(`[WebRTC] Skipping self: ${participant.username}`)
        continue
      }

      // Don't reconnect if already connected
      if (peersRef.current.get(odificuserId)?.isConnected) {
        console.log(`[WebRTC] Already connected to ${participant.username}`)
        continue
      }

      connectAttempts++
      try {
        console.log(`[WebRTC] Initiating connection to ${participant.username} (${odificuserId})`)
        await connectToPeer(odificuserId)
        // Small delay between connections to prevent overwhelming
        await new Promise(resolve => setTimeout(resolve, 100))
      } catch (err) {
        console.error(`[WebRTC] Failed to connect to ${participant.username}:`, err)
      }
    }

    console.log(`[WebRTC] Connection attempts made: ${connectAttempts}`)
  }, [participants, user?.id, connectToPeer])

  // Disconnect from a peer
  const disconnectFromPeer = useCallback((odificuserId: string) => {
    const peer = peersRef.current.get(odificuserId)
    if (peer) {
      console.log(`[WebRTC] Disconnecting from ${peer.username}`)

      peer.dataChannel?.close()
      peer.connection.close()

      peersRef.current.delete(odificuserId)
      connectionInitiatedRef.current.delete(odificuserId)
      pendingCandidatesRef.current.delete(odificuserId)
      peerScreenSharingRef.current.delete(odificuserId)
      peerCameraStreamIdRef.current.delete(odificuserId)

      setRemoteStreams(prev => {
        const next = new Map(prev)
        next.delete(odificuserId)
        return next
      })

      setRemoteScreenStreams(prev => {
        const next = new Map(prev)
        next.delete(odificuserId)
        return next
      })

      updatePeers()
    }
  }, [updatePeers])

  // Disconnect from all peers
  const disconnectAll = useCallback(() => {
    console.log('[WebRTC] Disconnecting from all peers')

    peersRef.current.forEach((peer) => {
      peer.dataChannel?.close()
      peer.connection.close()
    })

    peersRef.current.clear()
    connectionInitiatedRef.current.clear()
    pendingCandidatesRef.current.clear()
    makingOfferRef.current.clear()
    peerScreenSharingRef.current.clear()
    peerCameraStreamIdRef.current.clear()

    setRemoteStreams(new Map())
    setRemoteScreenStreams(new Map())
    setConnectionQuality('disconnected')

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop())
      localStreamRef.current = null
      setLocalStream(null)
    }

    updatePeers()
  }, [updatePeers])

  // Toggle audio track enabled state.
  // Only toggles the track; does NOT broadcast or update store state.
  // The caller (Match.tsx) is responsible for coordinating UI state and broadcasting.
  const toggleAudio = useCallback(() => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0]
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled
        console.log('[WebRTC] Audio track enabled:', audioTrack.enabled)
      }
    }
  }, [])

  // Toggle video track enabled state.
  // Only toggles the track; does NOT broadcast or update store state.
  // The caller (Match.tsx) is responsible for coordinating UI state and broadcasting.
  const toggleVideo = useCallback(() => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0]
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled
        console.log('[WebRTC] Video track enabled:', videoTrack.enabled)
      }
    }
  }, [])

  // Replace a track (e.g., when switching cameras)
  const replaceTrack = useCallback((oldTrack: MediaStreamTrack, newTrack: MediaStreamTrack) => {
    peersRef.current.forEach((peer) => {
      const sender = peer.connection.getSenders().find(s => s.track === oldTrack)
      if (sender) {
        sender.replaceTrack(newTrack)
      }
    })
  }, [])

  // Switch audio or video input device mid-call
  const switchDevice = useCallback(async (kind: 'audioinput' | 'videoinput', deviceId: string) => {
    const trackKind = kind === 'audioinput' ? 'audio' : 'video'
    console.log(`[WebRTC] Switching ${trackKind} device to ${deviceId}`)

    // Build constraints for just the track we want to replace
    const constraints: MediaStreamConstraints = kind === 'audioinput'
      ? { audio: { deviceId: { exact: deviceId }, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }
      : { video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }

    const newStream = await navigator.mediaDevices.getUserMedia(constraints)
    const newTrack = newStream.getTracks()[0]
    if (!newTrack) throw new Error('No track from new device')

    // Find and stop the old track on the local stream
    const localStream = localStreamRef.current
    if (localStream) {
      const oldTrack = localStream.getTracks().find(t => t.kind === trackKind)
      if (oldTrack) {
        // Replace on all peer connections
        peersRef.current.forEach((peer) => {
          const sender = peer.connection.getSenders().find(s => s.track?.kind === trackKind)
          if (sender) {
            sender.replaceTrack(newTrack)
          }
        })

        // Swap in the local stream object
        localStream.removeTrack(oldTrack)
        oldTrack.stop()
        localStream.addTrack(newTrack)
      } else {
        // No existing track — just add the new one
        localStream.addTrack(newTrack)
      }
    }

    // Force a re-render so the local video tile updates
    setLocalStream(localStreamRef.current ? new MediaStream(localStreamRef.current.getTracks()) : null)
    if (localStreamRef.current) {
      // Keep the ref pointing to the updated stream
      localStreamRef.current = localStreamRef.current
    }

    console.log(`[WebRTC] ${trackKind} device switched successfully`)
  }, [])

  // Send message to specific peer
  const sendMessage = useCallback((odificuserId: string, message: unknown) => {
    const peer = peersRef.current.get(odificuserId)
    if (peer?.dataChannel?.readyState === 'open') {
      peer.dataChannel.send(JSON.stringify(message))
    }
  }, [])

  // Broadcast message to all peers
  const broadcastMessage = useCallback((message: unknown) => {
    const data = JSON.stringify(message)
    peersRef.current.forEach((peer) => {
      if (peer.dataChannel?.readyState === 'open') {
        peer.dataChannel.send(data)
      }
    })
  }, [])

  // Start screen sharing - adds the screen video track to all peer connections
  const startScreenShare = useCallback((screenStream: MediaStream) => {
    const screenTrack = screenStream.getVideoTracks()[0]
    if (!screenTrack) {
      console.error('[WebRTC] No video track in screen share stream')
      return
    }

    console.log('[WebRTC] Adding screen share track to all peers')

    peersRef.current.forEach((peer, odificuserId) => {
      try {
        const sender = peer.connection.addTrack(screenTrack, screenStream)
        screenSendersRef.current.set(odificuserId, sender)
        console.log(`[WebRTC] Added screen share track to peer ${peer.username}`)
      } catch (err) {
        console.error(`[WebRTC] Failed to add screen share track to ${peer.username}:`, err)
      }
    })

    // Also notify via data channel so remote UI can label the stream
    broadcastMessage({ type: 'screen:start' })
  }, [broadcastMessage])

  // Stop screen sharing - removes the screen share track from all peer connections
  const stopScreenShare = useCallback(() => {
    console.log('[WebRTC] Removing screen share track from all peers')

    screenSendersRef.current.forEach((sender, odificuserId) => {
      const peer = peersRef.current.get(odificuserId)
      if (peer) {
        try {
          peer.connection.removeTrack(sender)
          console.log(`[WebRTC] Removed screen share track from peer ${peer.username}`)
        } catch (err) {
          console.error(`[WebRTC] Failed to remove screen share track from ${peer.username}:`, err)
        }
      }
    })
    screenSendersRef.current.clear()

    // Notify via data channel
    broadcastMessage({ type: 'screen:stop' })
  }, [broadcastMessage])

  // Handle incoming signaling messages
  useEffect(() => {
    if (!socketConnected) return

    // Handle incoming offer
    const handleOffer = async (data: { fromUserId: string; sdp: RTCSessionDescriptionInit }) => {
      const { fromUserId, sdp } = data

      // Find participant info
      const participant = participants.find(p =>
        p.odificuserId === fromUserId || p.id === fromUserId
      )
      const username = participant?.username || fromUserId

      console.log(`[WebRTC] Received offer from ${username}`)
      // The relay list is fixed when the connection is created, so have it first.
      await refreshIceServers()

      // Get or create peer connection
      let peer = peersRef.current.get(fromUserId)
      let pc: RTCPeerConnection

      if (peer) {
        pc = peer.connection
      } else {
        pc = createPeerConnection(fromUserId, username)
        peer = peersRef.current.get(fromUserId)!
      }

      // Perfect negotiation: handle offer collision
      const offerCollision = makingOfferRef.current.has(fromUserId) || pc.signalingState !== 'stable'

      // Determine politeness by comparing user IDs (lexicographically larger = polite)
      const weArePolite = (user?.id || '') > fromUserId

      if (offerCollision) {
        if (!weArePolite) {
          console.log(`[WebRTC] Ignoring offer from ${username} due to collision (we're impolite)`)
          return
        }
        console.log(`[WebRTC] Handling collision from ${username} (we're polite)`)
      }

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp))

        // Add local tracks if not already added
        if (localStreamRef.current) {
          const senders = pc.getSenders()
          localStreamRef.current.getTracks().forEach((track) => {
            const existingSender = senders.find(s => s.track?.kind === track.kind)
            if (!existingSender) {
              pc.addTrack(track, localStreamRef.current!)
            }
          })
        }

        // Process pending ICE candidates
        const pendingCandidates = pendingCandidatesRef.current.get(fromUserId) || []
        for (const candidate of pendingCandidates) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate))
        }
        pendingCandidatesRef.current.delete(fromUserId)

        // Create and send answer
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)

        console.log(`[WebRTC] Sending answer to ${username}`)
        emit('webrtc:answer', {
          targetUserId: fromUserId,
          sdp: pc.localDescription,
        })

        connectionInitiatedRef.current.add(fromUserId)
      } catch (err) {
        console.error(`[WebRTC] Error handling offer from ${username}:`, err)
      }
    }

    // Handle incoming answer
    const handleAnswer = async (data: { fromUserId: string; sdp: RTCSessionDescriptionInit }) => {
      const { fromUserId, sdp } = data

      const peer = peersRef.current.get(fromUserId)
      if (!peer) {
        console.warn(`[WebRTC] Received answer from unknown peer: ${fromUserId}`)
        return
      }

      console.log(`[WebRTC] Received answer from ${peer.username}`)

      try {
        await peer.connection.setRemoteDescription(new RTCSessionDescription(sdp))

        // Process pending ICE candidates
        const pendingCandidates = pendingCandidatesRef.current.get(fromUserId) || []
        for (const candidate of pendingCandidates) {
          await peer.connection.addIceCandidate(new RTCIceCandidate(candidate))
        }
        pendingCandidatesRef.current.delete(fromUserId)

        setIsConnecting(false)
      } catch (err) {
        console.error(`[WebRTC] Error handling answer from ${peer.username}:`, err)
      }
    }

    // Handle incoming ICE candidate
    const handleIceCandidate = async (data: { fromUserId: string; candidate: RTCIceCandidateInit }) => {
      const { fromUserId, candidate } = data

      const peer = peersRef.current.get(fromUserId)

      // If no peer connection yet, or remote description not set, queue the candidate
      if (!peer || !peer.connection.remoteDescription) {
        const pending = pendingCandidatesRef.current.get(fromUserId) || []
        pending.push(candidate)
        pendingCandidatesRef.current.set(fromUserId, pending)
        console.log(`[WebRTC] Queued ICE candidate from ${fromUserId}`)
        return
      }

      try {
        await peer.connection.addIceCandidate(new RTCIceCandidate(candidate))
        console.log(`[WebRTC] Added ICE candidate from ${peer.username}`)
      } catch (err) {
        console.error(`[WebRTC] Error adding ICE candidate:`, err)
      }
    }

    const unsubOffer = subscribe('webrtc:offer', handleOffer)
    const unsubAnswer = subscribe('webrtc:answer', handleAnswer)
    const unsubIce = subscribe('webrtc:ice-candidate', handleIceCandidate)

    return () => {
      unsubOffer()
      unsubAnswer()
      unsubIce()
    }
  }, [socketConnected, user?.id, participants, createPeerConnection, emit, subscribe])

  // Auto-connect when match starts.
  // Single effect handles both media initialization and peer connection.
  // Uses a ref guard to prevent the auto-connect from running multiple times.
  const autoConnectDoneRef = useRef<string | null>(null)

  useEffect(() => {
    if (!autoConnect || !matchId || !socketConnected) {
      return
    }
    if (participants.length === 0) {
      console.log('[WebRTC] Auto-connect skipped: no participants')
      return
    }
    // Only run auto-connect once per matchId
    if (autoConnectDoneRef.current === matchId) {
      return
    }
    autoConnectDoneRef.current = matchId

    let cancelled = false

    const attemptConnection = async () => {
      console.log('[WebRTC] Auto-connect starting, localStream alive:', isStreamAlive(localStreamRef.current))

      // Initialize media — always attempt, it will reuse existing stream if alive
      await Promise.all([initializeMedia(), refreshIceServers()])

      if (cancelled) return

      if (!localStreamRef.current) {
        console.warn('[WebRTC] Camera/mic unavailable -- connecting in receive-only mode')
      }

      console.log('[WebRTC] Auto-connecting to', participants.length, 'participants')
      await connectToAll()
    }

    // Small delay to let socket stabilize, not wait for media
    const timer = setTimeout(attemptConnection, 300)

    return () => {
      cancelled = true
      clearTimeout(timer)
      // Reset guard on cleanup so remount (StrictMode) retries properly
      if (autoConnectDoneRef.current === matchId) {
        autoConnectDoneRef.current = null
      }
    }
  }, [autoConnect, matchId, socketConnected, participants.length, initializeMedia, connectToAll, isStreamAlive])

  // Reset auto-connect guard when match ends
  useEffect(() => {
    if (!matchId) {
      autoConnectDoneRef.current = null
    }
  }, [matchId])

  // Cleanup on unmount - use a ref-based approach to avoid effect re-running
  // when disconnectAll reference changes
  const disconnectAllRef = useRef(disconnectAll)
  disconnectAllRef.current = disconnectAll

  useEffect(() => {
    return () => {
      disconnectAllRef.current()
    }
  }, [])

  // Periodically monitor connection quality
  useEffect(() => {
    const interval = setInterval(() => {
      peersRef.current.forEach((peer) => {
        if (peer.isConnected) {
          monitorConnectionQuality(peer.connection)
        }
      })
    }, 5000)

    return () => clearInterval(interval)
  }, [monitorConnectionQuality])

  return {
    peers: peersRef.current,
    localStream,
    remoteStreams,
    remoteScreenStreams,
    isConnecting,
    connectionQuality,
    error,
    mediaPermission,
    initializeMedia,
    requestMediaPermissions,
    connectToPeer,
    connectToAll,
    disconnectFromPeer,
    disconnectAll,
    toggleAudio,
    toggleVideo,
    replaceTrack,
    switchDevice,
    startScreenShare,
    stopScreenShare,
    sendMessage,
    broadcastMessage,
  }
}

export default useWebRTC
