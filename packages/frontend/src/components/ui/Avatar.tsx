import { motion } from 'framer-motion'
import { User } from 'lucide-react'
import { cn, getInitials, tierColors, type TierType } from '@/lib/utils'

export interface AvatarProps {
  src?: string | null
  name?: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  tier?: TierType
  online?: boolean
  showTierFrame?: boolean
  className?: string
}

const sizes = {
  xs: 'w-6 h-6 text-xs',
  sm: 'w-8 h-8 text-sm',
  md: 'w-10 h-10 text-base',
  lg: 'w-12 h-12 text-lg',
  xl: 'w-16 h-16 text-xl',
  '2xl': 'w-24 h-24 text-3xl',
}

const frameSizes = {
  xs: 'w-8 h-8',
  sm: 'w-10 h-10',
  md: 'w-12 h-12',
  lg: 'w-14 h-14',
  xl: 'w-20 h-20',
  '2xl': 'w-28 h-28',
}

const onlineDotSizes = {
  xs: 'w-1.5 h-1.5 border',
  sm: 'w-2 h-2 border',
  md: 'w-2.5 h-2.5 border-2',
  lg: 'w-3 h-3 border-2',
  xl: 'w-4 h-4 border-2',
  '2xl': 'w-5 h-5 border-2',
}

const tierGradients: Record<TierType, string> = {
  newbie: 'from-dark-500 via-dark-400 to-dark-500',
  bronze: 'from-amber-700 via-amber-500 to-amber-700',
  silver: 'from-gray-400 via-gray-200 to-gray-400',
  gold: 'from-yellow-600 via-yellow-400 to-yellow-600',
  platinum: 'from-cyan-500 via-cyan-300 to-cyan-500',
  diamond: 'from-blue-500 via-blue-300 to-blue-500',
  master: 'from-purple-600 via-purple-400 to-purple-600',
  legend: 'from-amber-500 via-rose-500 to-purple-500',
}

export function Avatar({
  src,
  name,
  size = 'md',
  tier,
  online,
  showTierFrame = true,
  className,
}: AvatarProps) {
  const initials = name ? getInitials(name) : ''

  const avatarContent = (
    <div
      className={cn(
        'relative rounded-full overflow-hidden flex items-center justify-center',
        'bg-gradient-to-br from-dark-700 to-dark-800',
        sizes[size],
        className
      )}
    >
      {src ? (
        <img
          src={src}
          alt={name || 'Avatar'}
          className="w-full h-full object-cover"
        />
      ) : initials ? (
        <span className="font-semibold text-dark-300">{initials}</span>
      ) : (
        <User className="w-1/2 h-1/2 text-dark-500" />
      )}

      {/* Online indicator */}
      {online !== undefined && (
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className={cn(
            'absolute bottom-0 right-0 rounded-full border-dark-900',
            onlineDotSizes[size],
            online ? 'bg-emerald-500' : 'bg-dark-500'
          )}
        >
          {online && (
            <motion.div
              className="absolute inset-0 rounded-full bg-emerald-400"
              animate={{ scale: [1, 1.5, 1], opacity: [1, 0, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
            />
          )}
        </motion.div>
      )}
    </div>
  )

  // If no tier or frame not wanted, return simple avatar
  if (!tier || !showTierFrame) {
    return avatarContent
  }

  // Avatar with tier frame
  return (
    <div className={cn('relative', frameSizes[size])}>
      {/* Tier frame */}
      <motion.div
        animate={tier === 'legend' ? { rotate: 360 } : undefined}
        transition={tier === 'legend' ? { duration: 10, repeat: Infinity, ease: 'linear' } : undefined}
        className={cn(
          'absolute inset-0 rounded-full p-0.5',
          'bg-gradient-to-r',
          tierGradients[tier]
        )}
      >
        <div className="w-full h-full rounded-full bg-dark-900" />
      </motion.div>

      {/* Inner glow */}
      <div
        className={cn(
          'absolute inset-1 rounded-full opacity-20',
          tierColors[tier].bg
        )}
      />

      {/* Avatar centered in frame */}
      <div className="absolute inset-1 flex items-center justify-center">
        {avatarContent}
      </div>

      {/* Sparkle effect for legend tier */}
      {tier === 'legend' && (
        <>
          {[0, 60, 120, 180, 240, 300].map((angle, i) => (
            <motion.div
              key={angle}
              className="absolute w-1 h-1 bg-white rounded-full"
              style={{
                top: '50%',
                left: '50%',
                transformOrigin: '0 0',
              }}
              animate={{
                opacity: [0, 1, 0],
                scale: [0, 1, 0],
                x: [0, Math.cos((angle * Math.PI) / 180) * 20],
                y: [0, Math.sin((angle * Math.PI) / 180) * 20],
              }}
              transition={{
                duration: 2,
                delay: i * 0.3,
                repeat: Infinity,
              }}
            />
          ))}
        </>
      )}
    </div>
  )
}

export default Avatar
