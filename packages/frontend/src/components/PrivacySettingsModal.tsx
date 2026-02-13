/**
 * Privacy Settings Modal - DTS||PES Phase 5
 *
 * Full-featured privacy configuration modal with toggle switches,
 * privacy level indicator, and clear descriptions for each setting.
 * Follows the existing AppearanceModal pattern.
 */

import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Wifi,
  WifiOff,
  MessageSquareLock,
  UserX,
  RotateCcw,
  Check,
  Info,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { usePrivacyStore, type PrivacyLevel } from '@/stores/privacyStore'

interface PrivacySettingsModalProps {
  isOpen: boolean
  onClose: () => void
}

// Privacy level configuration
const privacyLevelConfig: Record<PrivacyLevel, {
  label: string
  description: string
  color: string
  bgColor: string
  borderColor: string
  iconColor: string
  glowClass: string
}> = {
  standard: {
    label: 'Standard',
    description: 'Basic encryption enabled. Direct P2P connections may expose your IP.',
    color: 'text-dark-300',
    bgColor: 'bg-dark-700/50',
    borderColor: 'border-dark-600',
    iconColor: 'text-dark-400',
    glowClass: '',
  },
  enhanced: {
    label: 'Enhanced',
    description: 'Encryption active with IP leak protection. Good balance of privacy and performance.',
    color: 'text-gold-400',
    bgColor: 'bg-gold-500/10',
    borderColor: 'border-gold-500/30',
    iconColor: 'text-gold-400',
    glowClass: 'shadow-[0_0_15px_rgba(234,179,8,0.15)]',
  },
  maximum: {
    label: 'Maximum',
    description: 'All traffic relayed through TURN servers. Full encryption. Maximum anonymity.',
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/10',
    borderColor: 'border-emerald-500/30',
    iconColor: 'text-emerald-400',
    glowClass: 'shadow-[0_0_20px_rgba(16,185,129,0.2)]',
  },
}

// Toggle switch component
function ToggleSwitch({
  enabled,
  onToggle,
  disabled = false,
}: {
  enabled: boolean
  onToggle: () => void
  disabled?: boolean
}) {
  return (
    <button
      onClick={onToggle}
      disabled={disabled}
      className={cn(
        'relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-gold-500/50 focus:ring-offset-2 focus:ring-offset-dark-900',
        enabled ? 'bg-emerald-500' : 'bg-dark-600',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
      role="switch"
      aria-checked={enabled}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 shadow-sm',
          enabled ? 'translate-x-6' : 'translate-x-1'
        )}
      />
    </button>
  )
}

// Setting row component
function SettingRow({
  icon: Icon,
  iconColor,
  title,
  description,
  enabled,
  onToggle,
  tag,
  disabled = false,
}: {
  icon: typeof Shield
  iconColor: string
  title: string
  description: string
  enabled: boolean
  onToggle: () => void
  tag?: string
  disabled?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-4 p-4 rounded-xl transition-colors',
        enabled ? 'bg-dark-800/60 border border-dark-700/50' : 'bg-dark-800/30 border border-transparent',
        disabled && 'opacity-60'
      )}
    >
      <div className={cn('mt-0.5 p-2 rounded-lg', enabled ? 'bg-emerald-500/10' : 'bg-dark-700/50')}>
        <Icon size={18} className={cn(enabled ? iconColor : 'text-dark-500')} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <h4 className="text-sm font-medium text-white">{title}</h4>
          {tag && (
            <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded-full bg-gold-500/20 text-gold-400 border border-gold-500/30">
              {tag}
            </span>
          )}
        </div>
        <p className="text-xs text-dark-400 leading-relaxed">{description}</p>
      </div>
      <div className="flex-shrink-0 mt-1">
        <ToggleSwitch enabled={enabled} onToggle={onToggle} disabled={disabled} />
      </div>
    </div>
  )
}

export function PrivacySettingsModal({ isOpen, onClose }: PrivacySettingsModalProps) {
  const {
    relayOnlyMode,
    encryptSignaling,
    encryptChat,
    anonymousMode,
    blockWebRTCIPLeak,
    privacyLevel,
    toggleRelayMode,
    toggleEncryptSignaling,
    toggleEncryptChat,
    toggleAnonymousMode,
    toggleBlockWebRTCIPLeak,
    resetToDefaults,
  } = usePrivacyStore()

  const levelConfig = privacyLevelConfig[privacyLevel]

  // Lock body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  // Count active settings
  const activeCount = [relayOnlyMode, encryptSignaling, encryptChat, anonymousMode, blockWebRTCIPLeak]
    .filter(Boolean).length

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-dark-950/80 backdrop-blur-sm z-[99998]"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', duration: 0.5 }}
            className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[560px] md:max-h-[85vh] bg-dark-900 rounded-2xl border border-dark-700 shadow-2xl z-[99999] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-dark-700">
              <div className="flex items-center gap-3">
                <div className={cn(
                  'w-10 h-10 rounded-xl flex items-center justify-center transition-colors',
                  privacyLevel === 'maximum'
                    ? 'bg-gradient-to-br from-emerald-500 to-emerald-600'
                    : privacyLevel === 'enhanced'
                      ? 'bg-gradient-to-br from-gold-500 to-gold-600'
                      : 'bg-gradient-to-br from-dark-600 to-dark-700'
                )}>
                  <Shield size={20} className="text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Privacy & Security</h2>
                  <p className="text-sm text-dark-400">Control how your data is shared</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-dark-400 hover:text-white hover:bg-dark-800 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">

              {/* Privacy Level Indicator */}
              <div className={cn(
                'p-4 rounded-xl border transition-all',
                levelConfig.bgColor,
                levelConfig.borderColor,
                levelConfig.glowClass,
              )}>
                <div className="flex items-center gap-3 mb-3">
                  {privacyLevel === 'maximum' ? (
                    <ShieldCheck size={24} className="text-emerald-400" />
                  ) : privacyLevel === 'enhanced' ? (
                    <Shield size={24} className="text-gold-400" />
                  ) : (
                    <ShieldAlert size={24} className="text-dark-400" />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={cn('text-sm font-bold', levelConfig.color)}>
                        {levelConfig.label} Privacy
                      </span>
                      <span className="text-xs text-dark-500">
                        {activeCount}/5 protections active
                      </span>
                    </div>
                    <p className="text-xs text-dark-400 mt-0.5">{levelConfig.description}</p>
                  </div>
                </div>

                {/* Privacy level bar */}
                <div className="flex gap-1">
                  {[1, 2, 3].map((segment) => {
                    const isActive =
                      (privacyLevel === 'standard' && segment === 1) ||
                      (privacyLevel === 'enhanced' && segment <= 2) ||
                      (privacyLevel === 'maximum')

                    return (
                      <motion.div
                        key={segment}
                        className={cn(
                          'h-1.5 flex-1 rounded-full transition-colors',
                          isActive
                            ? privacyLevel === 'maximum'
                              ? 'bg-emerald-400'
                              : privacyLevel === 'enhanced'
                                ? 'bg-gold-400'
                                : 'bg-dark-500'
                            : 'bg-dark-700'
                        )}
                        initial={false}
                        animate={{
                          opacity: isActive ? 1 : 0.3,
                        }}
                        transition={{ duration: 0.3 }}
                      />
                    )
                  })}
                </div>
              </div>

              {/* Connection Privacy */}
              <div>
                <h3 className="text-sm font-semibold text-dark-300 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Wifi size={14} />
                  Connection Privacy
                </h3>
                <div className="space-y-3">
                  <SettingRow
                    icon={relayOnlyMode ? WifiOff : Wifi}
                    iconColor="text-emerald-400"
                    title="TURN Relay-Only Mode"
                    description="Force all media through TURN servers. Prevents peers from seeing your IP address via WebRTC. Slightly increases latency but provides maximum connection privacy."
                    enabled={relayOnlyMode}
                    onToggle={toggleRelayMode}
                  />
                  <SettingRow
                    icon={relayOnlyMode ? EyeOff : Eye}
                    iconColor="text-gold-400"
                    title="Block WebRTC IP Leak"
                    description="Filters out host and server-reflexive ICE candidates before sending them to peers. Only relay candidates are shared, preventing IP address exposure."
                    enabled={blockWebRTCIPLeak}
                    onToggle={toggleBlockWebRTCIPLeak}
                  />
                </div>
              </div>

              {/* Encryption */}
              <div>
                <h3 className="text-sm font-semibold text-dark-300 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Lock size={14} />
                  Encryption
                </h3>
                <div className="space-y-3">
                  <SettingRow
                    icon={encryptSignaling ? Lock : Unlock}
                    iconColor="text-primary-400"
                    title="Encrypt Signaling"
                    description="End-to-end encryption for WebRTC signaling messages (offers, answers, ICE candidates). Prevents man-in-the-middle attacks on connection setup."
                    enabled={encryptSignaling}
                    onToggle={toggleEncryptSignaling}
                    tag="Phase 2"
                  />
                  <SettingRow
                    icon={MessageSquareLock}
                    iconColor="text-accent-400"
                    title="Encrypt Chat Messages"
                    description="End-to-end encryption for text chat messages sent through the data channel. Only you and the other participant can read messages."
                    enabled={encryptChat}
                    onToggle={toggleEncryptChat}
                    tag="Phase 3"
                  />
                </div>
              </div>

              {/* Identity */}
              <div>
                <h3 className="text-sm font-semibold text-dark-300 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <UserX size={14} />
                  Identity
                </h3>
                <div className="space-y-3">
                  <SettingRow
                    icon={UserX}
                    iconColor="text-rose-400"
                    title="Anonymous Mode"
                    description="Use a randomly generated handle instead of your username during matches. Your profile and karma are still tracked, but other users cannot see your real identity."
                    enabled={anonymousMode}
                    onToggle={toggleAnonymousMode}
                  />
                </div>
              </div>

              {/* Info callout */}
              <div className="p-3 rounded-xl bg-dark-800/30 border border-dark-700/50 flex items-start gap-3">
                <Info size={16} className="text-dark-500 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-dark-500 leading-relaxed">
                  Privacy settings take effect on your next match. Enabling relay-only mode may
                  increase latency by 50-150ms as all media is routed through TURN servers instead of
                  direct peer-to-peer connections. Encryption settings marked with phase tags are
                  prepared for upcoming DTS||PES protocol upgrades.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between p-5 border-t border-dark-700 bg-dark-900/50">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw size={16} />}
                onClick={resetToDefaults}
                className="text-dark-400 hover:text-white"
              >
                Reset to Defaults
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Check size={16} />}
                onClick={onClose}
                className="bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-400 hover:to-gold-500"
              >
                Done
              </Button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

export default PrivacySettingsModal
