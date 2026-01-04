import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, Clock } from 'lucide-react'
import { VideoGrid } from '@/components/match/VideoGrid'
import { MatchControls } from '@/components/match/MatchControls'
import { ChatPanel } from '@/components/match/ChatPanel'
import { GameOverlay } from '@/components/match/GameOverlay'
import { KarmaPopup, useKarmaPopups } from '@/components/match/KarmaPopup'
import { ParticipantCard } from '@/components/match/ParticipantCard'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { useMatchStore } from '@/stores/matchStore'
import { useAuthStore } from '@/stores/authStore'
import { useMediaStream } from '@/hooks/useMediaStream'
import { cn, formatDuration } from '@/lib/utils'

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
    localStream: _localStream,
    toggleMute,
    toggleVideo,
    toggleChat,
    addMessage,
    setPinnedParticipant,
    endMatch,
    setLocalStream,
  } = useMatchStore()

  const { stream, startStream, stopStream, toggleVideo: toggleMediaVideo, toggleAudio } = useMediaStream()
  const { events, dismissEvent, addXP, addKarma } = useKarmaPopups()

  const [matchDuration, setMatchDuration] = useState(0)
  const [showEndModal, setShowEndModal] = useState(false)
  const [showGameOverlay, setShowGameOverlay] = useState(false)

  // Initialize media stream
  useEffect(() => {
    const initMedia = async () => {
      const mediaStream = await startStream()
      if (mediaStream) {
        setLocalStream(mediaStream)
      }
    }

    initMedia()

    return () => {
      stopStream()
    }
  }, [])

  // Track match duration
  useEffect(() => {
    if (status !== 'connected') return

    const interval = setInterval(() => {
      setMatchDuration((prev) => prev + 1)
    }, 1000)

    return () => clearInterval(interval)
  }, [status])

  // Simulate karma events (in production, these would come from the socket)
  useEffect(() => {
    if (status !== 'connected') return

    const xpInterval = setInterval(() => {
      addXP(5, 'Time in call')
    }, 60000) // Every minute

    return () => clearInterval(xpInterval)
  }, [status, addXP])

  const handleSendMessage = (content: string) => {
    addMessage({
      id: Math.random().toString(36).substring(2, 9),
      senderId: user?.id || 'local',
      senderName: user?.username || 'You',
      content,
      timestamp: Date.now(),
      type: 'text',
    })
  }

  const handleToggleMute = () => {
    toggleAudio()
    toggleMute()
  }

  const handleToggleVideo = () => {
    toggleMediaVideo()
    toggleVideo()
  }

  const handleSkip = () => {
    addKarma(-5, 'Skipped early')
    endMatch()
    navigate('/lobby')
  }

  const handleEndCall = () => {
    setShowEndModal(true)
  }

  const confirmEndCall = () => {
    if (matchDuration > 60) {
      addXP(25, 'Completed match')
      addKarma(10, 'Good conversation')
    }
    endMatch()
    navigate('/lobby')
  }

  const handleStartGame = (gameType: string) => {
    console.log('Starting game:', gameType)
    setShowGameOverlay(false)
    // In production, this would emit a socket event
  }

  const handleRateParticipant = (_participantId: string, rating: 'positive' | 'negative') => {
    if (rating === 'positive') {
      addXP(10, 'Positive rating given')
    }
    // In production, this would emit a socket event
  }

  // If not in a match, redirect to lobby
  useEffect(() => {
    if (status === 'idle' || status === 'ended') {
      navigate('/lobby')
    }
  }, [status, navigate])

  return (
    <div className="min-h-screen bg-dark-950 flex flex-col">
      {/* Header */}
      <header className="relative z-20 flex items-center justify-between px-6 py-4 bg-dark-900/80 backdrop-blur-xl border-b border-dark-800">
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
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-dark-800 border border-dark-700">
            <Clock size={16} className="text-primary-400" />
            <span className="text-sm font-mono text-white">{formatDuration(matchDuration)}</span>
          </div>

          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-500/20 border border-primary-500/30">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-sm text-primary-300">
              {participants.length + 1} connected
            </span>
          </div>
        </div>

        {/* Mode badge */}
        <div className="px-3 py-1.5 rounded-full bg-accent-500/20 border border-accent-500/30">
          <span className="text-sm font-medium text-accent-300">
            {matchId ? 'Live Match' : 'Connecting...'}
          </span>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 flex overflow-hidden">
        {/* Video area */}
        <motion.div
          animate={{
            marginRight: isChatOpen ? '384px' : '0px',
          }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className={cn(
            'flex-1 p-4 overflow-hidden',
            isChatOpen && 'lg:mr-96'
          )}
        >
          <VideoGrid
            participants={participants}
            localParticipant={localParticipant}
            localStream={stream}
            pinnedParticipantId={pinnedParticipantId}
            onPinParticipant={(id) =>
              setPinnedParticipant(pinnedParticipantId === id ? null : id)
            }
            className="h-full"
          />
        </motion.div>

        {/* Chat panel */}
        <ChatPanel
          messages={messages}
          isOpen={isChatOpen}
          onClose={toggleChat}
          onSendMessage={handleSendMessage}
          currentUserId={user?.id}
        />
      </main>

      {/* Controls */}
      <div className="relative z-20 flex justify-center pb-6 px-4">
        <MatchControls
          isMuted={isMuted}
          isVideoOff={isVideoOff}
          isChatOpen={isChatOpen}
          onToggleMute={handleToggleMute}
          onToggleVideo={handleToggleVideo}
          onToggleChat={toggleChat}
          onSkip={handleSkip}
          onEnd={handleEndCall}
          onStartGame={() => setShowGameOverlay(true)}
          onLike={() => addXP(5, 'Liked match')}
        />
      </div>

      {/* Karma popups */}
      <KarmaPopup events={events} onDismiss={dismissEvent} />

      {/* Game overlay */}
      <GameOverlay
        isOpen={showGameOverlay}
        onClose={() => setShowGameOverlay(false)}
        onStartGame={handleStartGame}
      />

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
    </div>
  )
}

export default Match
