import { useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { cn } from '@/lib/utils'
import { VideoTile } from '@/components/ui/VideoTile'
import type { Participant } from '@/stores/matchStore'

export interface VideoGridProps {
  participants: Participant[]
  localParticipant?: Participant | null
  localStream?: MediaStream | null
  pinnedParticipantId?: string | null
  onPinParticipant?: (id: string) => void
  className?: string
}

export function VideoGrid({
  participants,
  localParticipant,
  localStream,
  pinnedParticipantId,
  onPinParticipant,
  className,
}: VideoGridProps) {
  // Calculate grid layout based on participant count
  const allParticipants = useMemo(() => {
    const all: (Participant & { isLocal?: boolean })[] = []

    // Add remote participants
    participants.forEach((p) => all.push(p))

    // Add local participant
    if (localParticipant) {
      all.push({ ...localParticipant, isLocal: true })
    }

    return all
  }, [participants, localParticipant])

  const participantCount = allParticipants.length

  // Grid layout configurations based on participant count
  const gridConfig = useMemo(() => {
    if (pinnedParticipantId) {
      return 'pinned'
    }

    if (participantCount <= 1) return 'single'
    if (participantCount === 2) return 'duo'
    if (participantCount <= 4) return 'quad'
    if (participantCount <= 6) return 'six'
    if (participantCount <= 9) return 'nine'
    return 'twelve'
  }, [participantCount, pinnedParticipantId])

  const gridClasses = {
    single: 'grid-cols-1',
    duo: 'grid-cols-1 md:grid-cols-2',
    quad: 'grid-cols-2',
    six: 'grid-cols-2 lg:grid-cols-3',
    nine: 'grid-cols-3',
    twelve: 'grid-cols-3 lg:grid-cols-4',
    pinned: '',
  }

  // For pinned layout
  const pinnedParticipant = pinnedParticipantId
    ? allParticipants.find((p) => p.id === pinnedParticipantId)
    : null
  const unpinnedParticipants = pinnedParticipantId
    ? allParticipants.filter((p) => p.id !== pinnedParticipantId)
    : []

  if (gridConfig === 'pinned' && pinnedParticipant) {
    return (
      <div className={cn('flex flex-col lg:flex-row gap-4 h-full', className)}>
        {/* Pinned participant - large view */}
        <motion.div
          layout
          className="flex-1 min-h-0"
        >
          <VideoTile
            stream={pinnedParticipant.isLocal ? localStream : pinnedParticipant.stream}
            name={pinnedParticipant.username}
            tier={pinnedParticipant.tier}
            isMuted={pinnedParticipant.isMuted}
            isVideoOff={pinnedParticipant.isVideoOff}
            isSpeaking={pinnedParticipant.isSpeaking}
            isPinned
            isLocal={pinnedParticipant.isLocal}
            size="full"
            onPin={() => onPinParticipant?.(pinnedParticipant.id)}
            className="w-full h-full"
          />
        </motion.div>

        {/* Other participants - sidebar */}
        {unpinnedParticipants.length > 0 && (
          <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto lg:overflow-x-hidden lg:w-48 no-scrollbar">
            <AnimatePresence>
              {unpinnedParticipants.map((participant) => (
                <motion.div
                  key={participant.id}
                  layout
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="flex-shrink-0 w-32 lg:w-full"
                >
                  <VideoTile
                    stream={participant.isLocal ? localStream : participant.stream}
                    name={participant.username}
                    tier={participant.tier}
                    isMuted={participant.isMuted}
                    isVideoOff={participant.isVideoOff}
                    isSpeaking={participant.isSpeaking}
                    isLocal={participant.isLocal}
                    size="sm"
                    onPin={() => onPinParticipant?.(participant.id)}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    )
  }

  return (
    <motion.div
      layout
      className={cn(
        'grid gap-4 h-full auto-rows-fr',
        gridClasses[gridConfig],
        className
      )}
    >
      <AnimatePresence mode="popLayout">
        {allParticipants.map((participant) => (
          <motion.div
            key={participant.id}
            layout
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{
              type: 'spring',
              stiffness: 300,
              damping: 25,
            }}
          >
            <VideoTile
              stream={participant.isLocal ? localStream : participant.stream}
              name={participant.username}
              tier={participant.tier}
              isMuted={participant.isMuted}
              isVideoOff={participant.isVideoOff}
              isSpeaking={participant.isSpeaking}
              isLocal={participant.isLocal}
              size={participantCount <= 2 ? 'lg' : participantCount <= 4 ? 'md' : 'sm'}
              onPin={() => onPinParticipant?.(participant.id)}
              className="w-full h-full"
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  )
}

export default VideoGrid
