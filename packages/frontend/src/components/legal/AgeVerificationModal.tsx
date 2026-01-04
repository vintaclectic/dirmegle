import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ShieldAlert, Calendar, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { LogoIcon } from '@/components/ui/Logo'

const STORAGE_KEY = 'dirmegle-age-verified'

interface AgeVerificationModalProps {
  onVerified: () => void
  onDenied: () => void
}

export function AgeVerificationModal({ onVerified, onDenied }: AgeVerificationModalProps) {
  const [show, setShow] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)

  useEffect(() => {
    const verified = localStorage.getItem(STORAGE_KEY)
    if (verified === 'true') {
      onVerified()
    } else {
      setShow(true)
    }
  }, [onVerified])

  const handleConfirm = () => {
    if (!acknowledged) return
    localStorage.setItem(STORAGE_KEY, 'true')
    setShow(false)
    onVerified()
  }

  const handleDeny = () => {
    setShow(false)
    onDenied()
  }

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="relative w-full max-w-lg bg-dark-900 rounded-3xl border border-dark-700 shadow-2xl overflow-hidden"
          >
            {/* Header gradient */}
            <div className="h-2 bg-gradient-to-r from-primary-500 via-purple-500 to-accent-500" />

            <div className="p-8">
              {/* Logo and icon */}
              <div className="flex justify-center mb-6">
                <div className="relative">
                  <LogoIcon size="xl" />
                  <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-amber-500 flex items-center justify-center">
                    <ShieldAlert className="w-4 h-4 text-white" />
                  </div>
                </div>
              </div>

              {/* Title */}
              <h2 className="text-2xl font-bold text-white text-center mb-2">
                Age Verification Required
              </h2>
              <p className="text-dark-400 text-center mb-6">
                You must be 18 years or older to use Dirmegle
              </p>

              {/* Warning box */}
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 mb-6">
                <div className="flex items-start gap-3">
                  <Calendar className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-200">
                    <p className="font-medium mb-1">Important Notice</p>
                    <p className="text-amber-200/80">
                      Dirmegle connects you with strangers via video chat. This platform may contain
                      mature content and is intended for adults only. By continuing, you confirm that
                      you are at least 18 years old.
                    </p>
                  </div>
                </div>
              </div>

              {/* Terms summary */}
              <div className="space-y-3 mb-6 text-sm text-dark-300">
                <p>By entering Dirmegle, you agree to:</p>
                <ul className="space-y-2 pl-4">
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                    Our <a href="/terms" className="text-primary-400 hover:underline">Terms of Service</a>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                    Our <a href="/privacy" className="text-primary-400 hover:underline">Privacy Policy</a>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                    Our <a href="/guidelines" className="text-primary-400 hover:underline">Community Guidelines</a>
                  </li>
                </ul>
              </div>

              {/* Acknowledgment checkbox */}
              <label className="flex items-start gap-3 p-4 rounded-xl bg-dark-800 border border-dark-600 cursor-pointer hover:bg-dark-750 transition-colors mb-6">
                <div className="relative flex-shrink-0 mt-0.5">
                  <input
                    type="checkbox"
                    checked={acknowledged}
                    onChange={(e) => setAcknowledged(e.target.checked)}
                    className="sr-only"
                  />
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                    acknowledged
                      ? 'bg-primary-500 border-primary-500'
                      : 'border-dark-500 bg-dark-700'
                  }`}>
                    {acknowledged && <Check className="w-3 h-3 text-white" />}
                  </div>
                </div>
                <span className="text-sm text-dark-200">
                  I confirm that I am at least <strong className="text-white">18 years old</strong> and
                  I agree to the Terms of Service, Privacy Policy, and Community Guidelines.
                </span>
              </label>

              {/* Buttons */}
              <div className="flex gap-3">
                <Button
                  variant="ghost"
                  onClick={handleDeny}
                  className="flex-1"
                  leftIcon={<X size={18} />}
                >
                  Exit
                </Button>
                <Button
                  onClick={handleConfirm}
                  disabled={!acknowledged}
                  className="flex-1"
                  leftIcon={<Check size={18} />}
                >
                  I'm 18+ - Enter
                </Button>
              </div>

              {/* Footer text */}
              <p className="text-xs text-dark-500 text-center mt-6">
                Video chat is unmoderated and may expose you to inappropriate content.
                Use at your own risk. Report violations to help keep our community safe.
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function useAgeVerification() {
  const [isVerified, setIsVerified] = useState<boolean | null>(null)

  useEffect(() => {
    const verified = localStorage.getItem(STORAGE_KEY) === 'true'
    setIsVerified(verified)
  }, [])

  const verify = () => {
    localStorage.setItem(STORAGE_KEY, 'true')
    setIsVerified(true)
  }

  const clearVerification = () => {
    localStorage.removeItem(STORAGE_KEY)
    setIsVerified(false)
  }

  return { isVerified, verify, clearVerification }
}

export default AgeVerificationModal
