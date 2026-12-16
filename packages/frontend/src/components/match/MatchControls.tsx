import { motion } from 'framer-motion'
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  SkipForward,
  MessageCircle,
  MoreHorizontal,
  Gamepad2,
  Heart,
  ThumbsDown,
  Share2,
  Settings,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useState } from 'react'

export interface MatchControlsProps {
  isMuted: boolean
  isVideoOff: boolean
  isChatOpen: boolean
  isScreenSharing?: boolean
  onToggleMute: () => void
  onToggleVideo: () => void
  onToggleChat: () => void
  onSkip: () => void
  onEnd: () => void
  onLike?: () => void
  onReport?: () => void
  onStartGame?: () => void
  onShareScreen?: () => void
  onOpenSettings?: () => void
  className?: string
}

export function MatchControls({
  isMuted,
  isVideoOff,
  isChatOpen,
  isScreenSharing,
  onToggleMute,
  onToggleVideo,
  onToggleChat,
  onSkip,
  onEnd,
  onLike,
  onReport,
  onStartGame,
  onShareScreen,
  onOpenSettings,
  className,
}: MatchControlsProps) {
  const [showMore, setShowMore] = useState(false)

  return (
    <motion.div
      initial={{ y: 50, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className={cn(
        'flex items-center justify-center gap-1 min-[375px]:gap-2 sm:gap-4 max-[374px]:!p-2',
        'p-4 rounded-2xl',
        'bg-dark-900/80 backdrop-blur-xl border border-dark-700',
        className
      )}
    >
      {/* Mute button */}
      <ControlButton
        onClick={onToggleMute}
        isActive={!isMuted}
        activeColor="bg-dark-700"
        inactiveColor="bg-rose-500/20"
        tooltip={isMuted ? 'Unmute' : 'Mute'}
      >
        {isMuted ? (
          <MicOff className="w-5 h-5 text-rose-400" />
        ) : (
          <Mic className="w-5 h-5 text-white" />
        )}
      </ControlButton>

      {/* Video button */}
      <ControlButton
        onClick={onToggleVideo}
        isActive={!isVideoOff}
        activeColor="bg-dark-700"
        inactiveColor="bg-rose-500/20"
        tooltip={isVideoOff ? 'Turn on camera' : 'Turn off camera'}
      >
        {isVideoOff ? (
          <VideoOff className="w-5 h-5 text-rose-400" />
        ) : (
          <Video className="w-5 h-5 text-white" />
        )}
      </ControlButton>

      {/* Divider */}
      <div className="w-px h-8 bg-dark-600 mx-2 hidden sm:block" />

      {/* Skip button */}
      <ControlButton
        onClick={onSkip}
        tooltip="Skip"
        className="text-amber-400"
      >
        <SkipForward className="w-5 h-5" />
      </ControlButton>

      {/* End call button */}
      <ControlButton
        onClick={onEnd}
        variant="danger"
        tooltip="End call"
        className="!bg-rose-600 hover:!bg-rose-500"
      >
        <PhoneOff className="w-5 h-5 text-white" />
      </ControlButton>

      {/* Divider */}
      <div className="w-px h-8 bg-dark-600 mx-2 hidden sm:block" />

      {/* Chat button */}
      <ControlButton
        onClick={onToggleChat}
        isActive={isChatOpen}
        activeColor="bg-primary-500/20"
        tooltip="Chat"
      >
        <MessageCircle
          className={cn(
            'w-5 h-5',
            isChatOpen ? 'text-primary-400' : 'text-white'
          )}
        />
      </ControlButton>

      {/* Game button */}
      {onStartGame && (
        <ControlButton
          onClick={onStartGame}
          tooltip="Start a game"
          className="hidden sm:flex"
        >
          <Gamepad2 className="w-5 h-5 text-accent-400" />
        </ControlButton>
      )}

      {/* Like button */}
      {onLike && (
        <ControlButton
          onClick={onLike}
          tooltip="Like"
          className="hidden sm:flex"
        >
          <Heart className="w-5 h-5 text-pink-400" />
        </ControlButton>
      )}

      {/* More options */}
      <div className="relative">
        <ControlButton
          onClick={() => setShowMore(!showMore)}
          isActive={showMore}
          tooltip="More options"
        >
          <MoreHorizontal className="w-5 h-5" />
        </ControlButton>

        {/* Dropdown menu */}
        {showMore && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="absolute bottom-full right-0 mb-2 p-2 rounded-xl
                       bg-dark-800 border border-dark-600 shadow-xl min-w-[160px]"
          >
            <MenuItem icon={<Gamepad2 size={16} />} onClick={onStartGame} className="sm:hidden">
              Start Game
            </MenuItem>
            <MenuItem icon={<Heart size={16} />} onClick={onLike} className="sm:hidden">
              Like
            </MenuItem>
            <MenuItem icon={<ThumbsDown size={16} />} onClick={onReport}>
              Report User
            </MenuItem>
            <MenuItem
              icon={<Share2 size={16} />}
              onClick={onShareScreen}
            >
              {isScreenSharing ? 'Stop Sharing' : 'Share Screen'}
            </MenuItem>
            <MenuItem icon={<Settings size={16} />} onClick={onOpenSettings}>
              Settings
            </MenuItem>
          </motion.div>
        )}
      </div>
    </motion.div>
  )
}

interface ControlButtonProps {
  onClick?: () => void
  children: React.ReactNode
  isActive?: boolean
  activeColor?: string
  inactiveColor?: string
  variant?: 'default' | 'danger'
  tooltip?: string
  className?: string
}

function ControlButton({
  onClick,
  children,
  isActive = false,
  activeColor = 'bg-primary-500/20',
  inactiveColor = 'bg-dark-700',
  variant = 'default',
  tooltip,
  className,
}: ControlButtonProps) {
  return (
    <motion.button
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      title={tooltip}
      className={cn(
        'relative flex items-center justify-center w-10 h-10 min-[375px]:w-12 min-[375px]:h-12 rounded-full',
        'transition-colors duration-200',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
        variant === 'danger'
          ? 'bg-rose-600 hover:bg-rose-500'
          : isActive
          ? activeColor
          : inactiveColor,
        'hover:bg-opacity-80',
        className
      )}
    >
      {children}
    </motion.button>
  )
}

interface MenuItemProps {
  icon: React.ReactNode
  children: React.ReactNode
  onClick?: () => void
  className?: string
}

function MenuItem({ icon, children, onClick, className }: MenuItemProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 w-full px-3 py-2 rounded-lg',
        'text-sm text-dark-200 hover:text-white hover:bg-dark-700',
        'transition-colors',
        className
      )}
    >
      {icon}
      {children}
    </button>
  )
}

export default MatchControls
