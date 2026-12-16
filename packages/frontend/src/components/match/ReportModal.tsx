import { useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  AlertTriangle,
  Shield,
  Send,
  Loader2,
  CheckCircle,
  Ban,
  MessageCircle,
  Camera,
  Volume2,
  UserX,
  Skull,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useSocketStore } from '@/stores/socketStore'
import { cn } from '@/lib/utils'

interface ReportModalProps {
  isOpen: boolean
  onClose: () => void
  participantId: string
  participantName: string
}

const REPORT_REASONS = [
  {
    id: 'harassment',
    label: 'Harassment or Bullying',
    icon: MessageCircle,
    description: 'Verbal abuse, threats, or intimidation',
    severity: 'high',
  },
  {
    id: 'inappropriate_content',
    label: 'Inappropriate Content',
    icon: Camera,
    description: 'Nudity, sexual content, or explicit behavior',
    severity: 'high',
  },
  {
    id: 'hate_speech',
    label: 'Hate Speech',
    icon: Ban,
    description: 'Discrimination based on race, gender, religion, etc.',
    severity: 'high',
  },
  {
    id: 'spam',
    label: 'Spam or Scam',
    icon: AlertTriangle,
    description: 'Promotional content, phishing, or scam attempts',
    severity: 'medium',
  },
  {
    id: 'impersonation',
    label: 'Impersonation',
    icon: UserX,
    description: 'Pretending to be someone else',
    severity: 'medium',
  },
  {
    id: 'underage',
    label: 'Underage User',
    icon: Shield,
    description: 'User appears to be under 18',
    severity: 'critical',
  },
  {
    id: 'threats',
    label: 'Threats or Violence',
    icon: Skull,
    description: 'Threats of harm or violent behavior',
    severity: 'critical',
  },
  {
    id: 'audio_issues',
    label: 'Audio Abuse',
    icon: Volume2,
    description: 'Playing loud sounds, music, or screaming',
    severity: 'low',
  },
  {
    id: 'other',
    label: 'Other',
    icon: AlertTriangle,
    description: 'Something else not listed above',
    severity: 'medium',
  },
]

export function ReportModal({
  isOpen,
  onClose,
  participantId,
  participantName,
}: ReportModalProps) {
  const { socket } = useSocketStore()
  const [selectedReason, setSelectedReason] = useState<string | null>(null)
  const [additionalDetails, setAdditionalDetails] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [blockUser, setBlockUser] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async () => {
    if (!selectedReason || !socket) return

    setIsSubmitting(true)
    setError(null)

    try {
      const result: { ok: boolean; suspended?: boolean; message?: string } = await socket
        .timeout(8000)
        .emitWithAck('match:report', {
          odificuserId: participantId,
          reason: selectedReason,
          details: additionalDetails || undefined,
          block: blockUser,
        })
      if (!result.ok) {
        setError(result.message || 'Your report could not be saved. Please try again.')
        return
      }
      setSubmitted(true)
      setTimeout(onClose, 2500)
    } catch {
      setError('No answer from the server, so your report may not be saved. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const selectedReasonData = REPORT_REASONS.find((r) => r.id === selectedReason)

  // In <body>, above the match page: its video panels stack over anything inside it.
  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[400] flex items-center justify-center p-4"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative w-full max-w-md bg-dark-900 rounded-2xl border border-dark-700 shadow-2xl overflow-hidden"
          >
            {submitted ? (
              // Success State
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-8 text-center"
              >
                <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                  <CheckCircle className="w-8 h-8 text-emerald-400" />
                </div>
                <h3 className="text-xl font-semibold text-white mb-2">Report Submitted</h3>
                <p className="text-dark-400">
                  Saved for review.{blockUser ? ` You won't be matched with ${participantName} again.` : ''}
                </p>
              </motion.div>
            ) : (
              <>
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b border-dark-700">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center">
                      <Shield className="w-5 h-5 text-rose-400" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-white">Report User</h2>
                      <p className="text-sm text-dark-400">Reporting {participantName}</p>
                    </div>
                  </div>
                  <button
                    onClick={onClose}
                    className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700 transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* Content */}
                <div className="p-5 max-h-[60vh] overflow-y-auto">
                  {/* Reason Selection */}
                  <div className="space-y-2 mb-6">
                    <label className="text-sm font-medium text-dark-300">
                      What's the issue? <span className="text-rose-400">*</span>
                    </label>
                    <div className="grid grid-cols-1 gap-2">
                      {REPORT_REASONS.map((reason) => (
                        <button
                          key={reason.id}
                          onClick={() => setSelectedReason(reason.id)}
                          className={cn(
                            'flex items-start gap-3 p-3 rounded-xl border text-left transition-all',
                            selectedReason === reason.id
                              ? 'bg-rose-500/10 border-rose-500/50'
                              : 'bg-dark-800/50 border-dark-700 hover:border-dark-500'
                          )}
                        >
                          <div
                            className={cn(
                              'w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0',
                              selectedReason === reason.id
                                ? 'bg-rose-500/20'
                                : 'bg-dark-700'
                            )}
                          >
                            <reason.icon
                              size={16}
                              className={cn(
                                selectedReason === reason.id
                                  ? 'text-rose-400'
                                  : 'text-dark-400'
                              )}
                            />
                          </div>
                          <div>
                            <div
                              className={cn(
                                'text-sm font-medium',
                                selectedReason === reason.id
                                  ? 'text-rose-300'
                                  : 'text-white'
                              )}
                            >
                              {reason.label}
                            </div>
                            <div className="text-xs text-dark-400">
                              {reason.description}
                            </div>
                          </div>
                          {reason.severity === 'critical' && (
                            <span className="ml-auto text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 font-medium">
                              URGENT
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Additional Details */}
                  <div className="mb-6">
                    <label
                      htmlFor="details"
                      className="block text-sm font-medium text-dark-300 mb-2"
                    >
                      Additional Details (optional)
                    </label>
                    <textarea
                      id="details"
                      value={additionalDetails}
                      onChange={(e) => setAdditionalDetails(e.target.value)}
                      placeholder="Provide any additional context that might help with the review..."
                      rows={3}
                      maxLength={500}
                      className="w-full px-4 py-3 rounded-xl bg-dark-800/50 border border-dark-700 text-white placeholder-dark-500 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500/50 transition-all resize-none text-sm"
                    />
                    <p className="mt-1 text-xs text-dark-500 text-right">
                      {additionalDetails.length}/500
                    </p>
                  </div>

                  {/* Block User Option */}
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-dark-800/50 border border-dark-700">
                    <input
                      type="checkbox"
                      id="block-user"
                      checked={blockUser}
                      onChange={(e) => setBlockUser(e.target.checked)}
                      className="w-4 h-4 rounded bg-dark-700 border-dark-600 text-rose-500 focus:ring-rose-500/30 focus:ring-offset-0"
                    />
                    <label htmlFor="block-user" className="text-sm text-dark-300">
                      Also block this user (you won't be matched with them again)
                    </label>
                  </div>

                  {/* Severity Warning */}
                  {selectedReasonData?.severity === 'critical' && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
                        <p className="text-sm text-rose-300">
                          This is a serious violation. Sending this
                          pauses their account right away until it has been reviewed.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </div>

                {error && (
                  <p role="alert" className="px-5 pb-4 text-sm text-rose-400">
                    {error}
                  </p>
                )}

                {/* Footer */}
                <div className="p-5 border-t border-dark-700 flex justify-end gap-3">
                  <Button variant="ghost" onClick={onClose}>
                    Cancel
                  </Button>
                  <Button
                    variant="danger"
                    onClick={handleSubmit}
                    disabled={!selectedReason || isSubmitting}
                    leftIcon={
                      isSubmitting ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <Send size={18} />
                      )
                    }
                  >
                    {isSubmitting ? 'Submitting...' : 'Submit Report'}
                  </Button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

export default ReportModal
