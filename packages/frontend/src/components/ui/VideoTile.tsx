import { useRef, useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mic,
  MicOff,
  VideoOff,
  Pin,
  Maximize2,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Avatar } from './Avatar'
import { TierBadge, type TierType } from './Badge'

export interface VideoTileProps {
  stream?: MediaStream | null
  name: string
  tier?: TierType
  avatarUrl?: string
  isMuted?: boolean
  isVideoOff?: boolean
  isSpeaking?: boolean
  isPinned?: boolean
  isLocal?: boolean
  size?: 'sm' | 'md' | 'lg' | 'full'
  onPin?: () => void
  onMute?: () => void
  onExpand?: () => void
  className?: string
}

const sizes = {
  sm: 'min-h-[120px] max-h-[150px]',
  md: 'min-h-[180px] max-h-[240px]',
  lg: 'min-h-[240px] max-h-[360px]',
  full: 'min-h-[400px]',
}

export function VideoTile({
  stream,
  name,
  tier,
  avatarUrl,
  isMuted = false,
  isVideoOff = false,
  isSpeaking = false,
  isPinned = false,
  isLocal = false,
  size = 'md',
  onPin,
  onMute,
  onExpand,
  className,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isHovering, setIsHovering] = useState(false)

  // Wire stream to video element and ensure playback starts.
  // Runs when stream changes OR when the video element mounts (conditional render).
  useEffect(() => {
    const video = videoRef.current
    if (!video || !stream) return

    // Only update srcObject if it changed (avoids unnecessary resets)
    if (video.srcObject !== stream) {
      video.srcObject = stream
    }

    // Ensure playback starts (autoPlay alone isn't always reliable)
    video.play().catch(() => {})
  }, [stream])

  // Also wire stream when video element first mounts (conditional render timing)
  const videoCallbackRef = useCallback((el: HTMLVideoElement | null) => {
    (videoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el
    if (el && stream) {
      el.srcObject = stream
      el.play().catch(() => {})
    }
  }, [stream])

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      whileHover={{ scale: 1.01 }}
      transition={{ type: 'spring', stiffness: 300, damping: 25 }}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      className={cn(
        'relative rounded-2xl overflow-hidden',
        'bg-dark-900 border border-dark-700',
        'transition-all duration-300',
        isSpeaking && 'border-primary-500 shadow-glow',
        isPinned && 'border-accent-500 shadow-glow-cyan',
        sizes[size],
        className
      )}
    >
      {/* Video or Avatar fallback */}
      <div className="absolute inset-0">
        {stream && !isVideoOff ? (
          <video
            ref={videoCallbackRef}
            autoPlay
            playsInline
            muted={isLocal}
            className={cn(
              'w-full h-full object-cover',
              isLocal && 'transform scale-x-[-1]'
            )}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-dark-800 to-dark-900">
            <Avatar
              src={avatarUrl}
              name={name}
              size={size === 'sm' ? 'lg' : size === 'md' ? 'xl' : '2xl'}
              tier={tier}
            />
          </div>
        )}
      </div>

      {/* Speaking indicator ring */}
      <AnimatePresence>
        {isSpeaking && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 pointer-events-none"
          >
            <motion.div
              className="absolute inset-0 rounded-2xl border-2 border-primary-500"
              animate={{
                boxShadow: [
                  '0 0 0 0 rgba(139, 92, 246, 0.4)',
                  '0 0 0 8px rgba(139, 92, 246, 0)',
                ],
              }}
              transition={{ duration: 1, repeat: Infinity }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Gradient overlay for text readability */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/30 to-transparent pointer-events-none" />

      {/* Top bar - Tier and status */}
      <div className="absolute top-3 left-3 right-3 flex items-start justify-between">
        {tier && <TierBadge tier={tier} size="sm" showLabel={false} />}

        <div className="flex items-center gap-2">
          {isPinned && (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="p-1.5 rounded-lg bg-accent-500/20 text-accent-400"
            >
              <Pin size={14} />
            </motion.div>
          )}
          {isLocal && (
            <span className="px-2 py-0.5 rounded-full bg-primary-500/20 text-primary-300 text-xs font-medium">
              You
            </span>
          )}
        </div>
      </div>

      {/* Bottom bar - Name and audio/video status */}
      <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
        <div className="flex items-center gap-2">
          <span className="text-white font-medium text-sm text-shadow truncate max-w-[120px]">
            {name}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <motion.div
            animate={{
              backgroundColor: isMuted ? 'rgba(239, 68, 68, 0.2)' : 'rgba(0, 0, 0, 0.4)',
            }}
            className="p-1.5 rounded-lg backdrop-blur-sm"
          >
            {isMuted ? (
              <MicOff size={14} className="text-red-400" />
            ) : (
              <Mic size={14} className="text-white" />
            )}
          </motion.div>

          {isVideoOff && (
            <div className="p-1.5 rounded-lg bg-red-500/20 backdrop-blur-sm">
              <VideoOff size={14} className="text-red-400" />
            </div>
          )}
        </div>
      </div>

      {/* Hover controls */}
      <AnimatePresence>
        {isHovering && !isLocal && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-2"
          >
            {onMute && (
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={onMute}
                className="p-3 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-sm text-white transition-colors"
              >
                {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
              </motion.button>
            )}

            {onPin && (
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={onPin}
                className={cn(
                  'p-3 rounded-full backdrop-blur-sm transition-colors',
                  isPinned
                    ? 'bg-accent-500/30 text-accent-300'
                    : 'bg-black/50 hover:bg-black/70 text-white'
                )}
              >
                <Pin size={20} />
              </motion.button>
            )}

            {onExpand && (
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={onExpand}
                className="p-3 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-sm text-white transition-colors"
              >
                <Maximize2 size={20} />
              </motion.button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default VideoTile
