import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, Clock, WifiOff, Signal, Monitor, Mic, Video, Volume2, Layout, Camera, CameraOff, AlertTriangle, RefreshCw } from 'lucide-react'
import { PrivacyShieldIndicator } from '@/components/match/PrivacyShieldIndicator'
import { MatchControls } from '@/components/match/MatchControls'
import { ChatPanel } from '@/components/match/ChatPanel'
import { GameOverlay } from '@/components/match/GameOverlay'
import { ReportModal } from '@/components/match/ReportModal'
import { KarmaPopup, useKarmaPopups } from '@/components/match/KarmaPopup'
import { ParticipantCard } from '@/components/match/ParticipantCard'
import { DraggablePanel, isPhone } from '@/components/ui/DraggablePanel'
import { VideoTile } from '@/components/ui/VideoTile'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { useMatchStore } from '@/stores/matchStore'
import { useAuthStore } from '@/stores/authStore'
import { useUserStore } from '@/stores/userStore'
import { useWebRTC, type ConnectionQuality } from '@/hooks/useWebRTC'
import { useSocket } from '@/hooks/useSocket'
import { useGames } from '@/hooks/useGames'
import { useChatEncryption } from '@/hooks/useChatEncryption'
import { cn, formatDuration } from '@/lib/utils'
import { playMatchJoin, playMatchDisconnect, playMatchSkip } from '@/lib/sounds'

// Connection quality indicator component
function ConnectionIndicator({ quality }: { quality: ConnectionQuality }) {
  const config = {
    excellent: { icon: Signal, color: 'text-emerald-400', label: 'Excellent' },
    good: { icon: Signal, color: 'text-green-400', label: 'Good' },
    fair: { icon: Signal, color: 'text-yellow-400', label: 'Fair' },
    poor: { icon: WifiOff, color: 'text-orange-400', label: 'Poor' },
    disconnected: { icon: WifiOff, color: 'text-red-400', label: 'Disconnected' },
  }

  const { icon: Icon, color, label } = config[quality]

  return (
    <div className={cn('flex items-center gap-1', color)} title={`Connection: ${label}`}>
      <Icon size={14} />
      <span className="text-xs hidden sm:inline">{label}</span>
    </div>
  )
}

// Simple video element for screen share streams (no mirroring, no avatar fallback)
function ScreenShareVideo({ stream, className }: { stream: MediaStream; className?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream
    }
  }, [stream])

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      className={cn('w-full h-full object-contain bg-black', className)}
    />
  )
}

export function Match() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const {
    matchId,
    status,
    participants,
    localParticipant,
    pinnedParticipantId,
    messages,
    isChatOpen,
    isMuted,
    isVideoOff,
    toggleMute,
    toggleVideo,
    toggleChat,
    addMessage,
    setPinnedParticipant,
    endMatch,
    setLocalStream,
  } = useMatchStore()

  // Socket - used by Skip to rejoin queue directly without re-subscribing to matchmaking events
  const { emit: socketEmit } = useSocket()

  // Ref-based data message handler to break circular dep between useWebRTC and useChatEncryption
  const dataMessageHandlerRef = useRef<(fromUserId: string, data: any) => void>(() => {})

  const handleDataChannelMessage = useCallback((fromUserId: string, data: any) => {
    dataMessageHandlerRef.current(fromUserId, data)
  }, [])

  // WebRTC hook - handles all P2P connections
  const {
    localStream,
    remoteStreams,
    remoteScreenStreams,
    isConnecting,
    connectionQuality,
    error: webrtcError,
    mediaPermission,
    toggleAudio,
    toggleVideo: toggleWebRTCVideo,
    requestMediaPermissions,
    disconnectAll,
    broadcastMessage,
    startScreenShare,
    stopScreenShare,
    switchDevice,
  } = useWebRTC({ autoConnect: true, onDataMessage: handleDataChannelMessage })

  const [isRequestingMedia, setIsRequestingMedia] = useState(false)

  // Games hook - handles game socket events
  const {
    currentGame,
    startGame,
    vote,
    answer,
    chooseTruthOrDare,
    completeTruthOrDare,
    skipTruthOrDare,
    nextRound,
    endGame: endCurrentGame,
    isHost: isGameHost,
  } = useGames({
    onGameStarted: (gameType) => {
      console.log('[Match] Game started:', gameType)
      setShowGameOverlay(true)
    },
    onGameEnded: (result) => {
      console.log('[Match] Game ended:', result)
      addXP(result.xpAwarded[user?.id || ''] || 20, 'Game completed')
    },
  })

  // E2EE chat encryption hook
  const {
    e2eeActive,
    encryptMessage,
    decryptMessage,
    handleKeyExchange,
    destroySession: destroyCryptoSession,
  } = useChatEncryption({
    matchId,
    userId: user?.id,
    broadcastMessage,
  })

  // Wire up data channel message handling for E2EE and plaintext chat
  useEffect(() => {
    dataMessageHandlerRef.current = (fromUserId: string, data: any) => {
      switch (data.type) {
        case 'e2ee:pubkey':
          // Key exchange from remote peer
          console.log('[Match] Received E2EE public key from', fromUserId)
          handleKeyExchange(fromUserId, data.publicKey)
          break

        case 'chat:encrypted': {
          // Encrypted chat message -- attempt decryption
          const plaintext = decryptMessage({
            ciphertext: data.ciphertext,
            nonce: data.nonce,
            counter: data.counter,
            encrypted: true,
          })

          if (plaintext !== null) {
            addMessage({
              id: Math.random().toString(36).substring(2, 9),
              senderId: data.senderId || fromUserId,
              senderName: data.senderName || 'Peer',
              content: plaintext,
              timestamp: data.timestamp || Date.now(),
              type: 'text',
              encrypted: true,
            })
          } else {
            // Decryption failed -- show error message
            addMessage({
              id: Math.random().toString(36).substring(2, 9),
              senderId: data.senderId || fromUserId,
              senderName: data.senderName || 'Peer',
              content: '',
              timestamp: data.timestamp || Date.now(),
              type: 'text',
              encrypted: true,
              decryptionError: 'Failed to decrypt message',
            })
          }
          break
        }

        case 'chat':
          // Plaintext chat message from peer
          addMessage({
            id: Math.random().toString(36).substring(2, 9),
            senderId: data.senderId || fromUserId,
            senderName: data.senderName || 'Peer',
            content: data.content,
            timestamp: data.timestamp || Date.now(),
            type: 'text',
            encrypted: false,
          })
          break

        default:
          // Unknown data channel message type
          console.log('[Match] Unhandled data channel message type:', data.type)
          break
      }
    }
  }, [handleKeyExchange, decryptMessage, addMessage])

  const { events, dismissEvent, addXP, addKarma } = useKarmaPopups()
  const recordMatchCompleted = useUserStore((s) => s.recordMatchCompleted)
  const updateStats = useUserStore((s) => s.updateStats)

  const [matchDuration, setMatchDuration] = useState(0)
  const [showEndModal, setShowEndModal] = useState(false)
  const [showGameOverlay, setShowGameOverlay] = useState(false)
  const [showReportModal, setShowReportModal] = useState(false)
  const [showSettingsModal, setShowSettingsModal] = useState(false)
  const [reportingParticipant, setReportingParticipant] = useState<{ id: string; name: string } | null>(null)
  const [isScreenSharing, setIsScreenSharing] = useState(false)
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null)

  // Refs for unmount cleanup (avoids stale closure in useEffect return)
  const screenStreamRef = useRef<MediaStream | null>(null)
  const isScreenSharingRef = useRef(false)
  screenStreamRef.current = screenStream
  isScreenSharingRef.current = isScreenSharing

  // Device selection state
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([])
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedAudioDevice, setSelectedAudioDevice] = useState<string>('')
  const [selectedVideoDevice, setSelectedVideoDevice] = useState<string>('')

  // Clean up screen share tracks on component unmount (browser back, forced nav, etc.)
  useEffect(() => {
    return () => {
      if (isScreenSharingRef.current && screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(track => track.stop())
        console.log('[Match] Screen share tracks stopped on unmount')
      }
    }
  }, [])

  // Update local stream in store when it changes
  useEffect(() => {
    if (localStream) {
      setLocalStream(localStream)
    }
  }, [localStream, setLocalStream])

  // Play sound when match connects
  const prevStatusRef = useRef(status)
  useEffect(() => {
    if (status === 'connected' && prevStatusRef.current !== 'connected') {
      playMatchJoin()
    } else if (prevStatusRef.current === 'connected' && status !== 'connected') {
      playMatchDisconnect()
    }
    prevStatusRef.current = status
  }, [status])

  // Track match duration
  useEffect(() => {
    if (status !== 'connected') return

    const interval = setInterval(() => {
      setMatchDuration((prev) => prev + 1)
    }, 1000)

    return () => clearInterval(interval)
  }, [status])

  // Award XP for time in call
  useEffect(() => {
    if (status !== 'connected') return

    const xpInterval = setInterval(() => {
      addXP(5, 'Time in call')
    }, 60000) // Every minute

    return () => clearInterval(xpInterval)
  }, [status, addXP])

  // Log WebRTC errors
  useEffect(() => {
    if (webrtcError) {
      console.error('[Match] WebRTC error:', webrtcError)
    }
  }, [webrtcError])

  // Get participants with their remote streams
  const participantsWithStreams = useMemo(() =>
    participants.map((participant) => {
      const odificuserId = participant.odificuserId || participant.id
      return {
        ...participant,
        stream: remoteStreams.get(odificuserId) || participant.stream,
      }
    }),
    [participants, remoteStreams]
  )

  const handleSendMessage = useCallback((content: string) => {
    // Try to encrypt the message if E2EE is active
    const encrypted = encryptMessage(content)

    if (encrypted) {
      // Add plaintext to local display (we know the content, no need to decrypt our own)
      addMessage({
        id: Math.random().toString(36).substring(2, 9),
        senderId: user?.id || 'local',
        senderName: user?.username || 'You',
        content,
        timestamp: Date.now(),
        type: 'text',
        encrypted: true,
      })

      // Broadcast encrypted payload via data channel
      broadcastMessage({
        type: 'chat:encrypted',
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        counter: encrypted.counter,
        encrypted: true,
        senderId: user?.id,
        senderName: user?.username,
        timestamp: Date.now(),
      })
    } else {
      // Plaintext fallback -- E2EE not active
      addMessage({
        id: Math.random().toString(36).substring(2, 9),
        senderId: user?.id || 'local',
        senderName: user?.username || 'You',
        content,
        timestamp: Date.now(),
        type: 'text',
        encrypted: false,
      })

      // Broadcast plaintext via data channel
      broadcastMessage({
        type: 'chat',
        content,
        senderId: user?.id,
        senderName: user?.username,
        timestamp: Date.now(),
      })
    }
  }, [user, addMessage, broadcastMessage, encryptMessage])

  const handleToggleMute = useCallback(() => {
    toggleAudio()
    toggleMute()
    broadcastMessage({ type: 'mute', muted: !isMuted })
  }, [toggleAudio, toggleMute, isMuted, broadcastMessage])

  const handleToggleVideo = useCallback(() => {
    toggleWebRTCVideo()
    toggleVideo()
    broadcastMessage({ type: 'video', videoOff: !isVideoOff })
  }, [toggleWebRTCVideo, toggleVideo, isVideoOff, broadcastMessage])

  const handleSkip = useCallback(() => {
    playMatchSkip()
    // Clean up screen sharing before leaving
    if (isScreenSharing && screenStream) {
      stopScreenShare()
      screenStream.getTracks().forEach(track => track.stop())
      setScreenStream(null)
      setIsScreenSharing(false)
    }
    addKarma(-5, 'Skipped early')
    recordMatchCompleted(matchDuration)
    destroyCryptoSession()
    disconnectAll()
    endMatch()
    // Tell server to leave match first, then navigate to lobby with autoQueue flag
    socketEmit('match:leave' as any, undefined)
    navigate('/lobby?autoQueue=1')
  }, [isScreenSharing, screenStream, stopScreenShare, addKarma, matchDuration, recordMatchCompleted, destroyCryptoSession, disconnectAll, endMatch, socketEmit, navigate])

  const handleEndCall = useCallback(() => {
    setShowEndModal(true)
  }, [])

  const confirmEndCall = useCallback(() => {
    // Clean up screen sharing before leaving
    if (isScreenSharing && screenStream) {
      stopScreenShare()
      screenStream.getTracks().forEach(track => track.stop())
      setScreenStream(null)
      setIsScreenSharing(false)
    }
    if (matchDuration > 60) {
      addXP(25, 'Completed match')
      addKarma(10, 'Good conversation')
    }
    recordMatchCompleted(matchDuration)
    destroyCryptoSession()
    disconnectAll()
    endMatch()
    navigate('/lobby')
  }, [isScreenSharing, screenStream, stopScreenShare, matchDuration, addXP, addKarma, recordMatchCompleted, destroyCryptoSession, disconnectAll, endMatch, navigate])

  const handleStartGame = useCallback((gameType: string) => {
    console.log('[Match] Starting game via socket:', gameType)
    // Start game via socket (this will notify the server, which broadcasts to all participants)
    startGame(gameType)
    // Also broadcast via data channel for redundancy
    broadcastMessage({ type: 'game:start', gameType })
    // Keep overlay open - it will show game UI when game:started event arrives
  }, [startGame, broadcastMessage])

  const handleRateParticipant = useCallback((_participantId: string, rating: 'positive' | 'negative') => {
    if (rating === 'positive') {
      addXP(10, 'Positive rating given')
      updateStats({ positiveRatings: useUserStore.getState().stats.positiveRatings + 1 })
    } else {
      updateStats({ negativeRatings: useUserStore.getState().stats.negativeRatings + 1 })
    }
  }, [addXP, updateStats])

  // Handle report button click
  const handleReport = useCallback(() => {
    // Default to first participant if available
    if (participants.length > 0) {
      const participant = participants[0]
      setReportingParticipant({
        id: participant.odificuserId || participant.id,
        name: participant.username,
      })
      setShowReportModal(true)
    }
  }, [participants])

  // Handle screen sharing
  const handleShareScreen = useCallback(async () => {
    try {
      if (isScreenSharing && screenStream) {
        // Stop screen sharing - remove tracks from peer connections first
        stopScreenShare()
        screenStream.getTracks().forEach(track => track.stop())
        setScreenStream(null)
        setIsScreenSharing(false)
        console.log('[Match] Screen sharing stopped')
      } else {
        // Start screen sharing
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            cursor: 'always',
            displaySurface: 'monitor',
          } as MediaTrackConstraints,
          audio: true,
        })

        // Handle when user stops sharing via browser UI
        stream.getVideoTracks()[0].onended = () => {
          stopScreenShare()
          setScreenStream(null)
          setIsScreenSharing(false)
          console.log('[Match] Screen sharing stopped via browser UI')
        }

        // Add screen share track to all WebRTC peer connections
        startScreenShare(stream)

        setScreenStream(stream)
        setIsScreenSharing(true)
        console.log('[Match] Screen sharing started and tracks sent to peers')
      }
    } catch (error) {
      console.error('[Match] Screen sharing error:', error)
      // User cancelled or permission denied
    }
  }, [isScreenSharing, screenStream, startScreenShare, stopScreenShare])

  // Handle enabling camera/mic from the match page
  const handleEnableMedia = useCallback(async () => {
    setIsRequestingMedia(true)
    try {
      const result = await requestMediaPermissions()
      if (result === 'granted') {
        console.log('[Match] Media permissions granted, initializing...')
        // The stream is already set by requestMediaPermissions
      }
    } finally {
      setIsRequestingMedia(false)
    }
  }, [requestMediaPermissions])

  // Handle settings button click
  const handleOpenSettings = useCallback(() => {
    setShowSettingsModal(true)
  }, [])

  // Clean up screen sharing when match ends for ANY reason
  // (other user leaves, match:ended, participant_left, disconnect, etc.)
  useEffect(() => {
    if (status === 'connected') return

    if (isScreenSharing && screenStream) {
      stopScreenShare()
      screenStream.getTracks().forEach(track => track.stop())
      setScreenStream(null)
      setIsScreenSharing(false)
      console.log('[Match] Screen share auto-cleaned on status change:', status)
    }
  }, [status])

  // Redirect to lobby if not in a match
  useEffect(() => {
    if (status === 'idle' || status === 'ended') {
      navigate('/lobby')
    }
  }, [status, navigate])

  // Enumerate media devices when settings modal opens
  useEffect(() => {
    if (!showSettingsModal) return

    const enumerateDevices = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        setAudioDevices(devices.filter(d => d.kind === 'audioinput'))
        setVideoDevices(devices.filter(d => d.kind === 'videoinput'))

        // Set current selections from active tracks
        if (localStream) {
          const audioTrack = localStream.getAudioTracks()[0]
          const videoTrack = localStream.getVideoTracks()[0]
          if (audioTrack) {
            const settings = audioTrack.getSettings()
            if (settings.deviceId) setSelectedAudioDevice(settings.deviceId)
          }
          if (videoTrack) {
            const settings = videoTrack.getSettings()
            if (settings.deviceId) setSelectedVideoDevice(settings.deviceId)
          }
        }
      } catch (err) {
        console.error('[Match] Failed to enumerate devices:', err)
      }
    }

    enumerateDevices()

    // Re-enumerate if devices change (e.g., user plugs in a webcam)
    navigator.mediaDevices.addEventListener('devicechange', enumerateDevices)
    return () => navigator.mediaDevices.removeEventListener('devicechange', enumerateDevices)
  }, [showSettingsModal, localStream])

  // Handle device switch
  const handleSwitchAudioDevice = useCallback(async (deviceId: string) => {
    setSelectedAudioDevice(deviceId)
    try {
      await switchDevice('audioinput', deviceId)
    } catch (err) {
      console.error('[Match] Failed to switch audio device:', err)
    }
  }, [switchDevice])

  const handleSwitchVideoDevice = useCallback(async (deviceId: string) => {
    setSelectedVideoDevice(deviceId)
    try {
      await switchDevice('videoinput', deviceId)
    } catch (err) {
      console.error('[Match] Failed to switch video device:', err)
    }
  }, [switchDevice])

  // Debug logging
  useEffect(() => {
    console.log('[Match] Render state:', {
      matchId,
      status,
      participantsCount: participants.length,
      localStream: !!localStream,
      remoteStreamsCount: remoteStreams.size,
      isConnecting,
      connectionQuality,
    })
  }, [matchId, status, participants.length, localStream, remoteStreams.size, isConnecting, connectionQuality])

  // Phones: everyone else fills the top (two per row in groups), you sit below.
  // Slot 0 is you. Null on wider screens, where panels float freely.
  const phoneVideo = (slot: number) => {
    if (!isPhone()) return null
    const gap = 8
    const top = 72
    const W = document.documentElement.clientWidth - gap * 2
    const H = window.innerHeight - top - 112
    const mine = Math.round(H * 0.36)
    if (slot === 0) return { x: gap, y: top + H - mine, width: Math.min(W, Math.round(mine * 1.3)), height: mine }
    const cols = participantsWithStreams.length > 1 ? 2 : 1
    const rows = Math.ceil(participantsWithStreams.length / cols)
    const width = (W - gap * (cols - 1)) / cols
    const height = (H - mine - gap * rows) / rows
    return {
      x: gap + ((slot - 1) % cols) * (width + gap),
      y: top + Math.floor((slot - 1) / cols) * (height + gap),
      width,
      height,
    }
  }
  const phone = phoneVideo(0)

  return (
    <div className="h-screen bg-dark-950 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="relative z-[200] flex items-center justify-between px-6 py-3 bg-dark-900/80 backdrop-blur-xl border-b border-dark-800 shrink-0">
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setShowEndModal(true)}
          className="flex items-center gap-2 text-dark-400 hover:text-white transition-colors"
        >
          <ArrowLeft size={20} />
          <span className="hidden sm:inline">Leave Match</span>
        </motion.button>

        {/* Match info */}
        <div className="flex items-center gap-3">
          {/* Duration */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-dark-800 border border-dark-700">
            <Clock size={14} className="text-primary-400" />
            <span className="text-xs font-mono text-white">{formatDuration(matchDuration)}</span>
          </div>

          {/* Connection quality */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-dark-800 border border-dark-700">
            <ConnectionIndicator quality={connectionQuality} />
          </div>

          {/* Privacy shield indicator */}
          <PrivacyShieldIndicator showLabel />

          {/* Connected count */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-500/20 border border-primary-500/30">
            <div className={cn(
              'w-2 h-2 rounded-full',
              isConnecting ? 'bg-yellow-500 animate-pulse' : 'bg-emerald-500 animate-pulse'
            )} />
            <span className="text-xs text-primary-300">
              {isConnecting ? 'Connecting...' : `${participants.length + 1} connected`}
            </span>
          </div>

          {/* Layout hint */}
          <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-dark-800/50 border border-dark-700/50">
            <Layout size={12} className="text-dark-400" />
            <span className="text-xs text-dark-400">Drag panels to rearrange</span>
          </div>
        </div>

        {/* Mode badge */}
        <div className="hidden sm:block px-3 py-1.5 rounded-full bg-accent-500/20 border border-accent-500/30">
          <span className="text-sm font-medium text-accent-300">
            {matchId ? 'Live Match' : 'Connecting...'}
          </span>
        </div>
      </header>

      {/* Media permission banner - shown only when permission is denied or errored */}
      <AnimatePresence>
        {(mediaPermission === 'denied' || mediaPermission === 'error') && status === 'connected' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="relative z-[200] shrink-0"
          >
            <div className={cn(
              'px-6 py-3 flex items-center justify-between gap-4',
              mediaPermission === 'denied'
                ? 'bg-rose-500/10 border-b border-rose-500/20'
                : 'bg-amber-500/10 border-b border-amber-500/20'
            )}>
              <div className="flex items-center gap-3">
                {mediaPermission === 'denied' ? (
                  <CameraOff size={18} className="text-rose-400 flex-shrink-0" />
                ) : (
                  <Camera size={18} className="text-amber-400 flex-shrink-0" />
                )}
                <div>
                  <p className={cn(
                    'text-sm font-medium',
                    mediaPermission === 'denied' ? 'text-rose-300' : 'text-amber-300'
                  )}>
                    {mediaPermission === 'denied'
                      ? 'Camera and microphone access was denied'
                      : 'Camera and microphone not enabled'}
                  </p>
                  <p className="text-xs text-dark-400 mt-0.5">
                    {mediaPermission === 'denied'
                      ? 'You are in receive-only mode. Update your browser permissions to enable camera.'
                      : 'Enable your camera and mic to share video with your match.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {mediaPermission !== 'denied' && (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleEnableMedia}
                    disabled={isRequestingMedia}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-500/20 border border-primary-500/30 text-primary-300 text-sm font-medium hover:bg-primary-500/30 transition-colors disabled:opacity-50"
                  >
                    {isRequestingMedia ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" />
                        Requesting...
                      </>
                    ) : (
                      <>
                        <Camera size={14} />
                        Enable Camera & Mic
                      </>
                    )}
                  </motion.button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================
          MAIN CANVAS - All panels float freely over this area
          ================================================================ */}
      <main className="flex-1 relative overflow-hidden">
        {/* Background grid pattern for spatial context */}
        <div className="absolute inset-0 bg-dark-950">
          <div
            className="absolute inset-0 opacity-[0.03]"
            style={{
              backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.15) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          />
        </div>

        {/* ---- LOCAL VIDEO (your camera) — always visible, falls back to user from authStore ---- */}
        {(localParticipant || user) && (
          <DraggablePanel
            id="video-local"
            title={`${localParticipant?.username || user?.username || 'You'} (You)`}
            icon={<Video size={14} className="text-emerald-400" />}
            visible
            defaultSize={phone ?? { width: 280, height: 220 }}
            minSize={{ width: 180, height: 150 }}
            maxSize={{ width: 640, height: 480 }}
            defaultPosition={phone ?? { x: 20, y: 120 }}
            resizable
            showMinimize
            contentClassName="overflow-hidden"
          >
            <VideoTile
              stream={localStream}
              name={localParticipant?.username || user?.username || 'You'}
              tier={localParticipant?.tier || user?.tier}
              isMuted={isMuted}
              isVideoOff={isVideoOff}
              isLocal
              size="full"
              onPin={localParticipant ? () => setPinnedParticipant(
                pinnedParticipantId === localParticipant.id ? null : localParticipant.id
              ) : undefined}
              className="w-full h-full !rounded-none !min-h-0 !max-h-none"
            />
          </DraggablePanel>
        )}

        {/* ---- REMOTE VIDEO(S) — positioned to the right, separated from local ---- */}
        {participantsWithStreams.map((participant, index) => (
          <DraggablePanel
            key={participant.id}
            id={`video-remote-${participant.id}`}
            title={participant.username}
            icon={<Video size={14} className="text-primary-400" />}
            visible
            defaultSize={phoneVideo(index + 1) ?? { width: 480, height: 360 }}
            minSize={{ width: 160, height: 120 }}
            maxSize={{ width: 960, height: 720 }}
            defaultPosition={phoneVideo(index + 1) ?? {
              x: 320 + (index * 500),
              y: 120,
            }}
            resizable
            showMinimize
            contentClassName="overflow-hidden"
          >
            <VideoTile
              stream={participant.stream}
              name={participant.username}
              tier={participant.tier}
              avatarUrl={participant.avatarUrl}
              isMuted={participant.isMuted}
              isVideoOff={participant.isVideoOff}
              isSpeaking={participant.isSpeaking}
              isPinned={pinnedParticipantId === participant.id}
              size="full"
              onPin={() => setPinnedParticipant(
                pinnedParticipantId === participant.id ? null : participant.id
              )}
              className="w-full h-full !rounded-none !min-h-0 !max-h-none"
            />
          </DraggablePanel>
        ))}

        {/* ---- LOCAL SCREEN SHARE — shown when user is sharing their screen ---- */}
        {isScreenSharing && screenStream && (
          <DraggablePanel
            id="screen-local"
            title="Your Screen"
            icon={<Monitor size={14} className="text-primary-400" />}
            visible
            defaultSize={{ width: 560, height: 380 }}
            minSize={{ width: 320, height: 220 }}
            maxSize={{ width: 1200, height: 900 }}
            defaultPosition={{ x: 20, y: 320 }}
            resizable
            showMinimize
            onClose={handleShareScreen}
            contentClassName="overflow-hidden"
            headerActions={
              <span className="text-xs text-primary-400 font-medium px-1.5 py-0.5 rounded bg-primary-500/15 animate-pulse">
                LIVE
              </span>
            }
          >
            <ScreenShareVideo stream={screenStream} />
          </DraggablePanel>
        )}

        {/* ---- REMOTE SCREEN SHARE(S) — one panel per remote peer sharing their screen ---- */}
        {Array.from(remoteScreenStreams.entries()).map(([odificuserId, stream], index) => {
          const participant = participants.find(
            (p) => p.odificuserId === odificuserId || p.id === odificuserId
          )
          const displayName = participant?.username || 'Peer'
          return (
            <DraggablePanel
              key={`screen-remote-${odificuserId}`}
              id={`screen-remote-${odificuserId}`}
              title={`${displayName}'s Screen`}
              icon={<Monitor size={14} className="text-accent-400" />}
              visible
              defaultSize={{ width: 560, height: 380 }}
              minSize={{ width: 320, height: 220 }}
              maxSize={{ width: 1200, height: 900 }}
              defaultPosition={{
                x: 340 + (index * 40),
                y: 320 + (index * 40),
              }}
              resizable
              showMinimize
              contentClassName="overflow-hidden"
              headerActions={
                <span className="text-xs text-accent-400 font-medium px-1.5 py-0.5 rounded bg-accent-500/15">
                  SCREEN
                </span>
              }
            >
              <ScreenShareVideo stream={stream} />
            </DraggablePanel>
          )
        })}

        {/* ---- CHAT PANEL (draggable, handled internally) ---- */}
        <ChatPanel
          messages={messages}
          isOpen={isChatOpen}
          onClose={toggleChat}
          onSendMessage={handleSendMessage}
          currentUserId={user?.id}
          e2eeActive={e2eeActive}
        />

        {/* ---- GAME OVERLAY (draggable, handled internally) ---- */}
        <GameOverlay
          isOpen={showGameOverlay || !!currentGame}
          onClose={() => {
            if (currentGame) {
              // If game is in progress, end it
              endCurrentGame()
            }
            setShowGameOverlay(false)
          }}
          onStartGame={handleStartGame}
          currentGame={currentGame}
          onVote={vote}
          onAnswer={answer}
          onChooseTruthOrDare={chooseTruthOrDare}
          onCompleteTruthOrDare={completeTruthOrDare}
          onSkipTruthOrDare={skipTruthOrDare}
          onNextRound={nextRound}
          onEndGame={endCurrentGame}
          isHost={isGameHost}
          userId={user?.id}
          participants={participants}
        />
      </main>

      {/* Controls (pinned to bottom) */}
      <div className="relative z-[200] flex justify-center pb-4 pt-2 px-4 shrink-0">
        <MatchControls
          isMuted={isMuted}
          isVideoOff={isVideoOff}
          isChatOpen={isChatOpen}
          isScreenSharing={isScreenSharing}
          onToggleMute={handleToggleMute}
          onToggleVideo={handleToggleVideo}
          onToggleChat={toggleChat}
          onSkip={handleSkip}
          onEnd={handleEndCall}
          onStartGame={() => setShowGameOverlay(true)}
          onLike={() => addXP(5, 'Liked match')}
          onReport={handleReport}
          onShareScreen={handleShareScreen}
          onOpenSettings={handleOpenSettings}
        />
      </div>

      {/* Karma popups */}
      <KarmaPopup events={events} onDismiss={dismissEvent} />

      {/* End match modal */}
      <Modal
        isOpen={showEndModal}
        onClose={() => setShowEndModal(false)}
        title="End Match?"
        size="md"
      >
        <div className="space-y-6">
          <p className="text-dark-300">
            Are you sure you want to end this match? You can rate the participants
            before leaving.
          </p>

          {/* Participant cards for rating */}
          <div className="space-y-3">
            {participants.map((participant) => (
              <ParticipantCard
                key={participant.id}
                id={participant.id}
                username={participant.username}
                avatarUrl={participant.avatarUrl}
                tier={participant.tier}
                karma={1500}
                matchDuration={matchDuration}
                onRate={(rating) => handleRateParticipant(participant.id, rating)}
              />
            ))}
          </div>

          <div className="flex gap-3 pt-4 border-t border-dark-700">
            <Button
              variant="ghost"
              onClick={() => setShowEndModal(false)}
              fullWidth
            >
              Keep Chatting
            </Button>
            <Button
              variant="danger"
              onClick={confirmEndCall}
              fullWidth
            >
              End Match
            </Button>
          </div>
        </div>
      </Modal>

      {/* Report Modal */}
      {reportingParticipant && (
        <ReportModal
          isOpen={showReportModal}
          onClose={() => {
            setShowReportModal(false)
            setReportingParticipant(null)
          }}
          participantId={reportingParticipant.id}
          participantName={reportingParticipant.name}
        />
      )}

      {/* Settings Modal */}
      <Modal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        title="Match Settings"
        size="md"
      >
        <div className="space-y-6">
          {/* Media Permission Notice */}
          {!localStream && (
            <div className={cn(
              'p-4 rounded-xl border',
              mediaPermission === 'denied'
                ? 'bg-rose-500/10 border-rose-500/20'
                : 'bg-amber-500/10 border-amber-500/20'
            )}>
              <div className="flex items-start gap-3">
                {mediaPermission === 'denied' ? (
                  <CameraOff size={20} className="text-rose-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle size={20} className="text-amber-400 flex-shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <p className={cn(
                    'text-sm font-medium',
                    mediaPermission === 'denied' ? 'text-rose-300' : 'text-amber-300'
                  )}>
                    {mediaPermission === 'denied'
                      ? 'Camera/mic permissions denied'
                      : 'Camera and microphone not active'}
                  </p>
                  <p className="text-xs text-dark-400 mt-1">
                    {mediaPermission === 'denied'
                      ? 'To enable, click the camera icon in your browser address bar and allow access, then refresh.'
                      : 'Click below to enable your camera and microphone for this match.'}
                  </p>
                  {mediaPermission !== 'denied' && (
                    <button
                      onClick={handleEnableMedia}
                      disabled={isRequestingMedia}
                      className="mt-2 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary-500/20 border border-primary-500/30 text-primary-300 text-xs font-medium hover:bg-primary-500/30 transition-colors disabled:opacity-50"
                    >
                      {isRequestingMedia ? (
                        <>
                          <RefreshCw size={12} className="animate-spin" />
                          Requesting...
                        </>
                      ) : (
                        <>
                          <Camera size={12} />
                          Enable Camera & Mic
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Audio Settings */}
          <div>
            <h4 className="text-sm font-medium text-dark-300 mb-3 flex items-center gap-2">
              <Mic size={16} className="text-primary-400" />
              Audio
            </h4>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-dark-800/50">
                <span className="text-sm text-white">Microphone</span>
                <button
                  onClick={handleToggleMute}
                  disabled={!localStream}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                    !localStream
                      ? 'bg-dark-700 text-dark-500 cursor-not-allowed'
                      : isMuted
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-emerald-500/20 text-emerald-400'
                  )}
                >
                  {!localStream ? 'No stream' : isMuted ? 'Muted' : 'Active'}
                </button>
              </div>
              {/* Microphone device selector */}
              {audioDevices.length > 0 && (
                <div className="p-3 rounded-xl bg-dark-800/50">
                  <label className="text-xs text-dark-400 mb-1.5 block">Microphone Source</label>
                  <select
                    value={selectedAudioDevice}
                    onChange={(e) => handleSwitchAudioDevice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-dark-700 border border-dark-600 text-sm text-white focus:outline-none focus:border-primary-500 transition-colors appearance-none cursor-pointer"
                  >
                    {audioDevices.map((device) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `Microphone ${audioDevices.indexOf(device) + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex items-center justify-between p-3 rounded-xl bg-dark-800/50">
                <div className="flex items-center gap-2">
                  <Volume2 size={16} className="text-dark-400" />
                  <span className="text-sm text-white">Output Volume</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  defaultValue="100"
                  className="w-24 h-1.5 bg-dark-600 rounded-full appearance-none cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* Video Settings */}
          <div>
            <h4 className="text-sm font-medium text-dark-300 mb-3 flex items-center gap-2">
              <Video size={16} className="text-primary-400" />
              Video
            </h4>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-dark-800/50">
                <span className="text-sm text-white">Camera</span>
                <button
                  onClick={handleToggleVideo}
                  disabled={!localStream}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                    !localStream
                      ? 'bg-dark-700 text-dark-500 cursor-not-allowed'
                      : isVideoOff
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-emerald-500/20 text-emerald-400'
                  )}
                >
                  {!localStream ? 'No stream' : isVideoOff ? 'Off' : 'On'}
                </button>
              </div>
              {/* Camera device selector */}
              {videoDevices.length > 0 && (
                <div className="p-3 rounded-xl bg-dark-800/50">
                  <label className="text-xs text-dark-400 mb-1.5 block">Camera Source</label>
                  <select
                    value={selectedVideoDevice}
                    onChange={(e) => handleSwitchVideoDevice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-dark-700 border border-dark-600 text-sm text-white focus:outline-none focus:border-primary-500 transition-colors appearance-none cursor-pointer"
                  >
                    {videoDevices.map((device) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || `Camera ${videoDevices.indexOf(device) + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex items-center justify-between p-3 rounded-xl bg-dark-800/50">
                <div className="flex items-center gap-2">
                  <Monitor size={16} className="text-dark-400" />
                  <span className="text-sm text-white">Screen Share</span>
                </div>
                <button
                  onClick={handleShareScreen}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                    isScreenSharing
                      ? 'bg-primary-500/20 text-primary-400'
                      : 'bg-dark-700 text-dark-300'
                  )}
                >
                  {isScreenSharing ? 'Sharing' : 'Start'}
                </button>
              </div>
            </div>
          </div>

          {/* Quality indicator */}
          <div className="p-4 rounded-xl bg-dark-800/30 border border-dark-700">
            <div className="flex items-center justify-between">
              <span className="text-sm text-dark-400">Connection Quality</span>
              <ConnectionIndicator quality={connectionQuality} />
            </div>
          </div>

          <Button
            variant="primary"
            fullWidth
            onClick={() => setShowSettingsModal(false)}
          >
            Done
          </Button>
        </div>
      </Modal>

      {/* WebRTC Error Toast */}
      {webrtcError && (
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed bottom-24 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-red-500/20 border border-red-500/30 text-red-300 text-sm z-[300]"
        >
          Connection issue: {webrtcError.message}
        </motion.div>
      )}

      {/* Screen sharing indicator */}
      {isScreenSharing && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed top-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-primary-500/20 border border-primary-500/30 text-primary-300 text-sm flex items-center gap-2 z-[300]"
        >
          <Monitor size={16} className="animate-pulse" />
          You are sharing your screen
          <button
            onClick={handleShareScreen}
            className="ml-2 px-2 py-0.5 rounded bg-primary-500/30 hover:bg-primary-500/50 text-primary-200 transition-colors"
          >
            Stop
          </button>
        </motion.div>
      )}
    </div>
  )
}

export default Match
