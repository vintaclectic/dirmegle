/**
 * Privacy Shield Indicator - DTS||PES Phase 5
 *
 * Displays a compact shield icon in the Match page header showing
 * the current privacy level of the connection:
 *
 * - Green shield:  E2EE active + relay mode (maximum privacy)
 * - Yellow shield: E2EE active but direct P2P (standard/enhanced privacy)
 * - Gray shield:   No encryption (fallback mode)
 */

import { motion } from 'framer-motion'
import { Shield, ShieldCheck, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePrivacyStore, type PrivacyLevel } from '@/stores/privacyStore'

interface PrivacyShieldIndicatorProps {
  className?: string
  showLabel?: boolean
}

const indicatorConfig: Record<PrivacyLevel, {
  icon: typeof Shield
  color: string
  bgColor: string
  borderColor: string
  label: string
  pulseColor: string
}> = {
  maximum: {
    icon: ShieldCheck,
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/20',
    borderColor: 'border-emerald-500/30',
    label: 'Max Privacy',
    pulseColor: 'bg-emerald-500',
  },
  enhanced: {
    icon: Shield,
    color: 'text-gold-400',
    bgColor: 'bg-gold-500/20',
    borderColor: 'border-gold-500/30',
    label: 'Enhanced',
    pulseColor: 'bg-gold-500',
  },
  standard: {
    icon: ShieldAlert,
    color: 'text-dark-400',
    bgColor: 'bg-dark-800',
    borderColor: 'border-dark-700',
    label: 'Standard',
    pulseColor: 'bg-dark-500',
  },
}

export function PrivacyShieldIndicator({ className, showLabel = false }: PrivacyShieldIndicatorProps) {
  const { privacyLevel, relayOnlyMode, encryptSignaling, encryptChat } = usePrivacyStore()
  const config = indicatorConfig[privacyLevel]
  const Icon = config.icon

  // Build tooltip text
  const features: string[] = []
  if (relayOnlyMode) features.push('TURN Relay')
  if (encryptSignaling) features.push('E2EE Signaling')
  if (encryptChat) features.push('E2EE Chat')
  const tooltip = features.length > 0
    ? `Privacy: ${config.label} (${features.join(', ')})`
    : `Privacy: ${config.label}`

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className={cn(
        'flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border transition-colors',
        config.bgColor,
        config.borderColor,
        className
      )}
      title={tooltip}
    >
      <div className="relative">
        <Icon size={14} className={config.color} />
        {/* Active pulse dot for maximum privacy */}
        {privacyLevel === 'maximum' && (
          <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
        )}
      </div>
      {showLabel && (
        <span className={cn('text-xs', config.color)}>
          {config.label}
        </span>
      )}
    </motion.div>
  )
}

export default PrivacyShieldIndicator
