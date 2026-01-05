import { useEffect, useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface Sparkle {
  id: number
  x: number
  y: number
  size: number
  duration: number
  delay: number
  color: 'gold' | 'primary' | 'white'
}

interface SparkleEffectProps {
  count?: number
  colors?: ('gold' | 'primary' | 'white')[]
  minSize?: number
  maxSize?: number
  className?: string
}

export function SparkleEffect({
  count = 20,
  colors = ['gold', 'primary', 'white'],
  minSize = 4,
  maxSize = 8,
  className = '',
}: SparkleEffectProps) {
  const [sparkles, setSparkles] = useState<Sparkle[]>([])

  const generateSparkle = (id: number): Sparkle => ({
    id,
    x: Math.random() * 100,
    y: Math.random() * 100,
    size: Math.random() * (maxSize - minSize) + minSize,
    duration: Math.random() * 2 + 1.5,
    delay: Math.random() * 3,
    color: colors[Math.floor(Math.random() * colors.length)],
  })

  useEffect(() => {
    const initialSparkles = Array.from({ length: count }, (_, i) => generateSparkle(i))
    setSparkles(initialSparkles)

    const interval = setInterval(() => {
      setSparkles(prev =>
        prev.map(sparkle => ({
          ...sparkle,
          x: Math.random() * 100,
          y: Math.random() * 100,
          delay: 0,
        }))
      )
    }, 4000)

    return () => clearInterval(interval)
  }, [count, colors, minSize, maxSize])

  const getColorClass = (color: 'gold' | 'primary' | 'white') => {
    switch (color) {
      case 'gold':
        return 'bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500'
      case 'primary':
        return 'bg-gradient-to-r from-primary-300 via-primary-400 to-primary-500'
      case 'white':
        return 'bg-white'
    }
  }

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}>
      <AnimatePresence>
        {sparkles.map((sparkle) => (
          <motion.div
            key={sparkle.id}
            className={`absolute rounded-full ${getColorClass(sparkle.color)}`}
            style={{
              left: `${sparkle.x}%`,
              top: `${sparkle.y}%`,
              width: sparkle.size,
              height: sparkle.size,
              filter: 'blur(0.5px)',
            }}
            initial={{ opacity: 0, scale: 0 }}
            animate={{
              opacity: [0, 1, 1, 0],
              scale: [0, 1, 1.2, 0],
              rotate: [0, 180, 360],
            }}
            transition={{
              duration: sparkle.duration,
              delay: sparkle.delay,
              repeat: Infinity,
              repeatDelay: Math.random() * 2,
              ease: 'easeInOut',
            }}
          />
        ))}
      </AnimatePresence>
    </div>
  )
}

interface ParticleFieldProps {
  density?: 'low' | 'medium' | 'high'
  variant?: 'luxury' | 'subtle' | 'celebration'
  className?: string
}

export function ParticleField({
  density = 'medium',
  variant = 'luxury',
  className = '',
}: ParticleFieldProps) {
  const particleCount = density === 'low' ? 15 : density === 'medium' ? 30 : 50

  const particles = useMemo(() =>
    Array.from({ length: particleCount }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 3 + 1,
      duration: Math.random() * 10 + 10,
      delay: Math.random() * 5,
      drift: Math.random() * 40 - 20,
    })),
    [particleCount]
  )

  const getVariantStyles = () => {
    switch (variant) {
      case 'luxury':
        return 'bg-gradient-to-t from-gold-400/60 via-gold-300/40 to-transparent'
      case 'subtle':
        return 'bg-gradient-to-t from-primary-400/40 via-primary-300/20 to-transparent'
      case 'celebration':
        return 'bg-gradient-to-t from-gold-400/70 via-primary-400/50 to-accent-400/30'
    }
  }

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}>
      {particles.map((particle) => (
        <motion.div
          key={particle.id}
          className={`absolute rounded-full ${getVariantStyles()}`}
          style={{
            left: `${particle.x}%`,
            width: particle.size,
            height: particle.size * 2,
          }}
          initial={{ y: '100vh', opacity: 0 }}
          animate={{
            y: [100 * (window.innerHeight / 100), -20],
            x: [0, particle.drift, 0],
            opacity: [0, 0.8, 0.8, 0],
          }}
          transition={{
            duration: particle.duration,
            delay: particle.delay,
            repeat: Infinity,
            ease: 'linear',
          }}
        />
      ))}
    </div>
  )
}

interface GlowOrbProps {
  color?: 'gold' | 'primary' | 'accent' | 'mixed'
  size?: 'sm' | 'md' | 'lg' | 'xl'
  position?: { x: string; y: string }
  animate?: boolean
  className?: string
}

export function GlowOrb({
  color = 'gold',
  size = 'md',
  position = { x: '50%', y: '50%' },
  animate = true,
  className = '',
}: GlowOrbProps) {
  const sizeClasses = {
    sm: 'w-32 h-32',
    md: 'w-64 h-64',
    lg: 'w-96 h-96',
    xl: 'w-[500px] h-[500px]',
  }

  const colorClasses = {
    gold: 'bg-gold-500/20',
    primary: 'bg-primary-500/20',
    accent: 'bg-accent-500/20',
    mixed: 'bg-gradient-to-br from-gold-500/20 via-primary-500/15 to-accent-500/10',
  }

  return (
    <motion.div
      className={`absolute rounded-full blur-[100px] ${sizeClasses[size]} ${colorClasses[color]} ${className}`}
      style={{ left: position.x, top: position.y, transform: 'translate(-50%, -50%)' }}
      animate={animate ? {
        scale: [1, 1.2, 1],
        opacity: [0.3, 0.5, 0.3],
      } : undefined}
      transition={{
        duration: 8,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
    />
  )
}

interface ShimmerBorderProps {
  children: React.ReactNode
  className?: string
  variant?: 'gold' | 'primary' | 'rainbow'
}

export function ShimmerBorder({
  children,
  className = '',
  variant = 'gold',
}: ShimmerBorderProps) {
  const gradientMap = {
    gold: 'from-transparent via-gold-400/50 to-transparent',
    primary: 'from-transparent via-primary-400/50 to-transparent',
    rainbow: 'from-transparent via-gold-400/50 via-primary-400/50 to-transparent',
  }

  return (
    <div className={`relative ${className}`}>
      <div className="absolute -inset-[1px] rounded-[inherit] overflow-hidden">
        <motion.div
          className={`absolute inset-0 bg-gradient-to-r ${gradientMap[variant]}`}
          animate={{ x: ['-100%', '100%'] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
        />
      </div>
      <div className="relative bg-dark-900 rounded-[inherit]">
        {children}
      </div>
    </div>
  )
}

export default SparkleEffect
