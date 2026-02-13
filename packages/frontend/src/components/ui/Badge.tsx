import { motion } from 'framer-motion'
import { cn, tierColors, type TierType } from '@/lib/utils'
import type { ReactNode } from 'react'

export type BadgeVariant = 'default' | 'primary' | 'accent' | 'success' | 'warning' | 'danger'
export type { TierType } // Re-export for backwards compatibility

export interface BadgeProps {
  children: ReactNode
  variant?: BadgeVariant
  size?: 'sm' | 'md' | 'lg'
  animated?: boolean
  glow?: boolean
  className?: string
}

const variants: Record<BadgeVariant, string> = {
  default: 'bg-dark-700 text-dark-200 border-dark-600',
  primary: 'bg-primary-500/20 text-primary-300 border-primary-500/30',
  accent: 'bg-accent-500/20 text-accent-300 border-accent-500/30',
  success: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  warning: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  danger: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
}

const sizes = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-3 py-1 text-xs',
  lg: 'px-4 py-1.5 text-sm',
}

export function Badge({
  children,
  variant = 'default',
  size = 'md',
  animated = false,
  glow = false,
  className,
}: BadgeProps) {
  return (
    <motion.span
      initial={animated ? { scale: 0.8, opacity: 0 } : false}
      animate={animated ? { scale: 1, opacity: 1 } : undefined}
      whileHover={animated ? { scale: 1.05 } : undefined}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-semibold uppercase tracking-wide border',
        variants[variant],
        sizes[size],
        glow && variant === 'primary' && 'shadow-glow-sm',
        glow && variant === 'accent' && 'shadow-glow-cyan',
        className
      )}
    >
      {children}
    </motion.span>
  )
}

export interface TierBadgeProps {
  tier: TierType
  showLabel?: boolean
  size?: 'sm' | 'md' | 'lg'
  animated?: boolean
  className?: string
}

const tierLabels: Record<TierType, string> = {
  newbie: 'Newbie',
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  platinum: 'Platinum',
  diamond: 'Diamond',
  master: 'Master',
  legend: 'Legend',
}

const tierIcons: Record<TierType, string> = {
  newbie: '🌱',
  bronze: '🥉',
  silver: '🥈',
  gold: '🥇',
  platinum: '💎',
  diamond: '💠',
  master: '👑',
  legend: '🌟',
}

export function TierBadge({
  tier,
  showLabel = true,
  size = 'md',
  animated = true,
  className,
}: TierBadgeProps) {
  const colors = tierColors[tier]

  return (
    <motion.span
      initial={animated ? { scale: 0.8, opacity: 0 } : false}
      animate={animated ? { scale: 1, opacity: 1 } : undefined}
      whileHover={animated ? { scale: 1.05 } : undefined}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-semibold uppercase tracking-wide border',
        colors.bg,
        colors.text,
        colors.border,
        sizes[size],
        tier === 'legend' && 'animate-gradient-x bg-[length:200%_100%]',
        className
      )}
    >
      <span>{tierIcons[tier]}</span>
      {showLabel && <span>{tierLabels[tier]}</span>}
    </motion.span>
  )
}

export default Badge
