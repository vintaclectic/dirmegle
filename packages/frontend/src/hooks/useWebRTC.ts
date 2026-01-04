import { useState, useCallback, useRef, useEffect } from 'react'
import { useSocket } from './useSocket'

export interface PeerConnection {
  peerId: string
  connection: RTCPeerConnection
  stream: MediaStream | null
}

export interface UseWebRTCReturn {
  peers: Map<string, PeerConnection>
  localStream: MediaStream | null
  isConnecting: boolean
  error: Error | null
  initializeMedia: () => Promise<MediaStream | null>
  connectToPeer: (peerId: string) => Promise<void>
  disconnectFromPeer: (peerId: string) => void
  disconnectAll: () => void
  addLocalTrack: (track: MediaStreamTrack) => void
  removeLocalTrack: (track: MediaStreamTrack) => void
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
]

export function useWebRTC(): UseWebRTCReturn {
  const [peers, setPeers] = useState<Map<string, PeerConnection>>(new Map())
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [isConnecting, setIsConnecting] = useState(false)
  const [error, setError] = useState<Error | null>(null)

  const peersRef = useRef<Map<string, PeerConnection>>(new Map())
  const localStreamRef = useRef<MediaStream | null>(null)

  const { emit, subscribe, isConnected } = useSocket()

  // Initialize local media
  const initializeMedia = useCallback(async (): Promise<MediaStream | null> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      })

      localStreamRef.current = stream
      setLocalStream(stream)
      return stream
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to access media')
      setError(error)
      return null
    }
  }, [])

  // Create a new peer connection
  const createPeerConnection = useCallback((peerId: string): RTCPeerConnection => {
    const connection = new RTCPeerConnection({
      iceServers: ICE_SERVERS,
    })

    // Add local tracks to the connection
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        connection.addTrack(track, localStreamRef.current!)
      })
    }

    // Handle ICE candidates
    connection.onicecandidate = (event) => {
      if (event.candidate) {
        emit('webrtc:ice-candidate', {
          peerId,
          candidate: event.candidate,
        })
      }
    }

    // Handle connection state changes
    connection.onconnectionstatechange = () => {
      console.log(`[WebRTC] Connection state with ${peerId}:`, connection.connectionState)

      if (connection.connectionState === 'failed' || connection.connectionState === 'disconnected') {
        disconnectFromPeer(peerId)
      }
    }

    // Handle incoming tracks
    connection.ontrack = (event) => {
      console.log(`[WebRTC] Received track from ${peerId}`)

      const peerConnection = peersRef.current.get(peerId)
      if (peerConnection) {
        peerConnection.stream = event.streams[0]
        peersRef.current.set(peerId, peerConnection)
        setPeers(new Map(peersRef.current))
      }
    }

    return connection
  }, [emit])

  // Connect to a peer
  const connectToPeer = useCallback(
    async (peerId: string): Promise<void> => {
      setIsConnecting(true)
      setError(null)

      try {
        const connection = createPeerConnection(peerId)

        const peerConnection: PeerConnection = {
          peerId,
          connection,
          stream: null,
        }

        peersRef.current.set(peerId, peerConnection)
        setPeers(new Map(peersRef.current))

        // Create and send offer
        const offer = await connection.createOffer()
        await connection.setLocalDescription(offer)

        emit('webrtc:offer', {
          peerId,
          offer: connection.localDescription,
        })

        setIsConnecting(false)
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to connect to peer')
        setError(error)
        setIsConnecting(false)
        throw error
      }
    },
    [createPeerConnection, emit]
  )

  // Disconnect from a peer
  const disconnectFromPeer = useCallback((peerId: string) => {
    const peerConnection = peersRef.current.get(peerId)
    if (peerConnection) {
      peerConnection.connection.close()
      if (peerConnection.stream) {
        peerConnection.stream.getTracks().forEach((track) => track.stop())
      }
      peersRef.current.delete(peerId)
      setPeers(new Map(peersRef.current))
    }
  }, [])

  // Disconnect from all peers
  const disconnectAll = useCallback(() => {
    peersRef.current.forEach((peer) => {
      peer.connection.close()
      if (peer.stream) {
        peer.stream.getTracks().forEach((track) => track.stop())
      }
    })
    peersRef.current.clear()
    setPeers(new Map())

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop())
      localStreamRef.current = null
      setLocalStream(null)
    }
  }, [])

  // Add a local track to all peer connections
  const addLocalTrack = useCallback((track: MediaStreamTrack) => {
    if (!localStreamRef.current) return

    peersRef.current.forEach((peer) => {
      peer.connection.addTrack(track, localStreamRef.current!)
    })
  }, [])

  // Remove a local track from all peer connections
  const removeLocalTrack = useCallback((track: MediaStreamTrack) => {
    peersRef.current.forEach((peer) => {
      const senders = peer.connection.getSenders()
      const sender = senders.find((s) => s.track === track)
      if (sender) {
        peer.connection.removeTrack(sender)
      }
    })
  }, [])

  // Handle incoming WebRTC signals
  useEffect(() => {
    if (!isConnected) return

    // Handle incoming offer
    const handleOffer = async (data: { peerId: string; offer: RTCSessionDescriptionInit }) => {
      console.log('[WebRTC] Received offer from:', data.peerId)

      let peerConnection = peersRef.current.get(data.peerId)

      if (!peerConnection) {
        const connection = createPeerConnection(data.peerId)
        peerConnection = {
          peerId: data.peerId,
          connection,
          stream: null,
        }
        peersRef.current.set(data.peerId, peerConnection)
        setPeers(new Map(peersRef.current))
      }

      await peerConnection.connection.setRemoteDescription(new RTCSessionDescription(data.offer))

      const answer = await peerConnection.connection.createAnswer()
      await peerConnection.connection.setLocalDescription(answer)

      emit('webrtc:answer', {
        peerId: data.peerId,
        answer: peerConnection.connection.localDescription,
      })
    }

    // Handle incoming answer
    const handleAnswer = async (data: { peerId: string; answer: RTCSessionDescriptionInit }) => {
      console.log('[WebRTC] Received answer from:', data.peerId)

      const peerConnection = peersRef.current.get(data.peerId)
      if (peerConnection) {
        await peerConnection.connection.setRemoteDescription(new RTCSessionDescription(data.answer))
      }
    }

    // Handle incoming ICE candidate
    const handleIceCandidate = async (data: { peerId: string; candidate: RTCIceCandidateInit }) => {
      const peerConnection = peersRef.current.get(data.peerId)
      if (peerConnection) {
        await peerConnection.connection.addIceCandidate(new RTCIceCandidate(data.candidate))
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
  }, [isConnected, createPeerConnection, emit, subscribe])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnectAll()
    }
  }, [disconnectAll])

  return {
    peers,
    localStream,
    isConnecting,
    error,
    initializeMedia,
    connectToPeer,
    disconnectFromPeer,
    disconnectAll,
    addLocalTrack,
    removeLocalTrack,
  }
}

export default useWebRTC
