import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  className?: string
  showText?: boolean
  animated?: boolean
  variant?: 'default' | 'gold' | 'white'
}

const sizes = {
  sm: { icon: 32, text: 'text-lg', gap: 'gap-2' },
  md: { icon: 40, text: 'text-xl', gap: 'gap-2.5' },
  lg: { icon: 48, text: 'text-2xl', gap: 'gap-3' },
  xl: { icon: 64, text: 'text-3xl', gap: 'gap-3.5' },
  '2xl': { icon: 96, text: 'text-5xl', gap: 'gap-4' },
}

// Revolutionary logo - Abstract "D" with connection/discovery symbolism
// Represents two paths converging - meeting strangers, discovering connections
function LogoSVG({
  size = 40,
  animated = false,
  variant = 'default'
}: {
  size?: number
  animated?: boolean
  variant?: 'default' | 'gold' | 'white'
}) {
  const gradientId = `logo-gradient-${Math.random().toString(36).substr(2, 9)}`
  const glowId = `logo-glow-${Math.random().toString(36).substr(2, 9)}`

  const getGradientColors = () => {
    switch (variant) {
      case 'gold':
        return { start: '#fde047', mid: '#eab308', end: '#ca8a04' }
      case 'white':
        return { start: '#ffffff', mid: '#f1f5f9', end: '#e2e8f0' }
      default:
        return { start: '#fde047', mid: '#8B5CF6', end: '#06B6D4' }
    }
  }

  const colors = getGradientColors()

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        {/* Main gradient */}
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.start} />
          <stop offset="50%" stopColor={colors.mid} />
          <stop offset="100%" stopColor={colors.end} />
        </linearGradient>

        {/* Glow effect */}
        <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" result="coloredBlur" />
          <feMerge>
            <feMergeNode in="coloredBlur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Background circle with subtle glow */}
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="url(#logo-bg)"
        opacity="0.1"
      />

      {/* Main logo mark - stylized "D" with infinity/connection concept */}
      <g filter={`url(#${glowId})`}>
        {/* Left arc - represents "you" */}
        <motion.path
          d="M 25 50
             C 25 30, 40 15, 50 15
             C 60 15, 70 22, 75 35"
          stroke={`url(#${gradientId})`}
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
          initial={animated ? { pathLength: 0 } : undefined}
          animate={animated ? { pathLength: 1 } : undefined}
          transition={{ duration: 1, ease: "easeOut" }}
        />

        {/* Right arc - represents "them" (the stranger) */}
        <motion.path
          d="M 75 65
             C 70 78, 60 85, 50 85
             C 40 85, 25 70, 25 50"
          stroke={`url(#${gradientId})`}
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
          initial={animated ? { pathLength: 0 } : undefined}
          animate={animated ? { pathLength: 1 } : undefined}
          transition={{ duration: 1, ease: "easeOut", delay: 0.3 }}
        />

        {/* Connection point - the "meeting" */}
        <motion.circle
          cx="75"
          cy="50"
          r="6"
          fill={`url(#${gradientId})`}
          initial={animated ? { scale: 0, opacity: 0 } : undefined}
          animate={animated ? { scale: 1, opacity: 1 } : undefined}
          transition={{ duration: 0.5, delay: 0.8 }}
        />

        {/* Inner highlight dot */}
        <motion.circle
          cx="50"
          cy="50"
          r="4"
          fill={`url(#${gradientId})`}
          initial={animated ? { scale: 0 } : undefined}
          animate={animated ? { scale: [0, 1.2, 1] } : undefined}
          transition={{ duration: 0.6, delay: 1 }}
        />
      </g>

      {/* Decorative sparkles for gold variant */}
      {variant === 'gold' && (
        <>
          <motion.circle
            cx="20"
            cy="25"
            r="2"
            fill={colors.start}
            animate={animated ? { opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] } : undefined}
            transition={{ duration: 2, repeat: Infinity }}
          />
          <motion.circle
            cx="80"
            cy="20"
            r="1.5"
            fill={colors.mid}
            animate={animated ? { opacity: [0.5, 1, 0.5], scale: [1, 1.3, 1] } : undefined}
            transition={{ duration: 2.5, repeat: Infinity, delay: 0.5 }}
          />
          <motion.circle
            cx="85"
            cy="75"
            r="2"
            fill={colors.start}
            animate={animated ? { opacity: [0.4, 1, 0.4], scale: [0.9, 1.1, 0.9] } : undefined}
            transition={{ duration: 1.8, repeat: Infinity, delay: 1 }}
          />
        </>
      )}
    </svg>
  )
}

export function Logo({
  size = 'md',
  className,
  showText = true,
  animated = false,
  variant = 'default'
}: LogoProps) {
  const sizeConfig = sizes[size]

  return (
    <div className={cn('flex items-center', sizeConfig.gap, className)}>
      <motion.div
        whileHover={animated ? { scale: 1.05, rotate: 5 } : undefined}
        transition={{ type: 'spring', stiffness: 400, damping: 17 }}
      >
        <LogoSVG
          size={sizeConfig.icon}
          animated={animated}
          variant={variant}
        />
      </motion.div>
      {showText && (
        <motion.span
          className={cn(
            'font-display font-bold tracking-tight',
            sizeConfig.text,
            variant === 'gold'
              ? 'bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500 bg-clip-text text-transparent'
              : variant === 'white'
              ? 'text-white'
              : 'bg-gradient-to-r from-gold-300 via-primary-400 to-accent-400 bg-clip-text text-transparent'
          )}
          initial={animated ? { opacity: 0, x: -10 } : undefined}
          animate={animated ? { opacity: 1, x: 0 } : undefined}
          transition={{ duration: 0.5, delay: 0.5 }}
        >
          Dirmegle
        </motion.span>
      )}
    </div>
  )
}

export function LogoIcon({
  size = 'md',
  className,
  animated = false,
  variant = 'default'
}: Omit<LogoProps, 'showText'>) {
  const sizeConfig = sizes[size]

  return (
    <motion.div
      className={className}
      whileHover={animated ? { scale: 1.1, rotate: 10 } : undefined}
      transition={{ type: 'spring', stiffness: 400, damping: 17 }}
    >
      <LogoSVG
        size={sizeConfig.icon}
        animated={animated}
        variant={variant}
      />
    </motion.div>
  )
}

// Animated logo for loading/splash screens
export function LogoAnimated({
  size = 'xl',
  className,
  onAnimationComplete
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  className?: string
  onAnimationComplete?: () => void
}) {
  const sizeConfig = sizes[size]

  return (
    <motion.div
      className={cn('flex flex-col items-center', className)}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      onAnimationComplete={onAnimationComplete}
    >
      <motion.div
        animate={{
          filter: [
            'drop-shadow(0 0 10px rgba(234, 179, 8, 0.3))',
            'drop-shadow(0 0 20px rgba(234, 179, 8, 0.6))',
            'drop-shadow(0 0 10px rgba(234, 179, 8, 0.3))',
          ]
        }}
        transition={{ duration: 2, repeat: Infinity }}
      >
        <LogoSVG
          size={sizeConfig.icon * 1.5}
          animated={true}
          variant="gold"
        />
      </motion.div>
      <motion.span
        className={cn(
          'font-display font-bold tracking-tight mt-4',
          'text-4xl',
          'bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500 bg-clip-text text-transparent'
        )}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 1.2 }}
      >
        Dirmegle
      </motion.span>
      <motion.span
        className="text-dark-400 text-sm mt-2 tracking-widest uppercase"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5, delay: 1.5 }}
      >
        Discover Your Vibe
      </motion.span>
    </motion.div>
  )
}

export default Logo
