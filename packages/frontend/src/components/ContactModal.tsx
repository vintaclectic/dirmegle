import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  Send,
  Upload,
  Image,
  FileText,
  CheckCircle,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'

interface ContactModalProps {
  isOpen: boolean
  onClose: () => void
}

interface FormData {
  name: string
  email: string
  subject: string
  category: string
  message: string
  attachments: File[]
}

const CATEGORIES = [
  { value: 'general', label: 'General Inquiry' },
  { value: 'support', label: 'Technical Support' },
  { value: 'report', label: 'Report Issue' },
  { value: 'feedback', label: 'Feedback & Suggestions' },
  { value: 'business', label: 'Business Inquiry' },
  { value: 'legal', label: 'Legal Matter' },
]

export function ContactModal({ isOpen, onClose }: ContactModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const modalContentRef = useRef<HTMLDivElement>(null)
  const [formData, setFormData] = useState<FormData>({
    name: '',
    email: '',
    subject: '',
    category: 'general',
    message: '',
    attachments: [],
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  // Scroll to top when modal opens
  useEffect(() => {
    if (isOpen && modalContentRef.current) {
      modalContentRef.current.scrollTop = 0
    }
  }, [isOpen])

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    setError(null)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])

    // Validate file types (images and documents)
    const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 'text/plain']
    const invalidFiles = files.filter(f => !validTypes.includes(f.type))

    if (invalidFiles.length > 0) {
      setError('Only images (JPG, PNG, GIF, WebP) and documents (PDF, TXT) are allowed')
      return
    }

    // Validate total size (max 10MB total)
    const totalSize = files.reduce((sum, f) => sum + f.size, 0) +
                      formData.attachments.reduce((sum, f) => sum + f.size, 0)
    if (totalSize > 10 * 1024 * 1024) {
      setError('Total file size cannot exceed 10MB')
      return
    }

    // Max 5 files
    if (formData.attachments.length + files.length > 5) {
      setError('Maximum 5 attachments allowed')
      return
    }

    setFormData((prev) => ({
      ...prev,
      attachments: [...prev.attachments, ...files],
    }))
    setError(null)
  }

  const removeAttachment = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((_, i) => i !== index),
    }))
  }

  const validateForm = (): boolean => {
    if (!formData.name.trim()) {
      setError('Please enter your name')
      return false
    }
    if (!formData.email.trim()) {
      setError('Please enter your email')
      return false
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      setError('Please enter a valid email address')
      return false
    }
    if (!formData.subject.trim()) {
      setError('Please enter a subject')
      return false
    }
    if (!formData.message.trim()) {
      setError('Please enter a message')
      return false
    }
    if (formData.message.trim().length < 20) {
      setError('Message must be at least 20 characters')
      return false
    }
    return true
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) return

    setIsSubmitting(true)
    setError(null)

    try {
      const apiUrl = import.meta.env.VITE_API_URL || ''

      // Create FormData for file upload
      // Prepend Dirmegle to subject for email sorting
      const emailSubject = `[Dirmegle] ${formData.subject}`

      const submitData = new FormData()
      submitData.append('name', formData.name)
      submitData.append('email', formData.email)
      submitData.append('subject', emailSubject)
      submitData.append('category', formData.category)
      submitData.append('message', formData.message)
      formData.attachments.forEach((file, i) => {
        submitData.append(`attachment_${i}`, file)
      })

      const response = await fetch(`${apiUrl}/api/contact`, {
        method: 'POST',
        body: submitData,
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error?.message || 'Failed to send message')
      }

      setSubmitStatus('success')

      // Reset form after 3 seconds
      setTimeout(() => {
        setFormData({
          name: '',
          email: '',
          subject: '',
          category: 'general',
          message: '',
          attachments: [],
        })
        setSubmitStatus('idle')
        onClose()
      }, 3000)
    } catch (err) {
      setSubmitStatus('error')
      setError(err instanceof Error ? err.message : 'Failed to send message')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[5vh] sm:pt-[10vh] overflow-y-auto"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />

          {/* Modal with gold styling */}
          <motion.div
            ref={modalContentRef}
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            className="relative w-full max-w-lg rounded-2xl bg-dark-900 border border-gold-500/20 shadow-glass-gold overflow-hidden"
          >
            {/* Header with gold accent */}
            <div className="sticky top-0 z-10 flex items-center justify-between p-6 pb-4 bg-dark-900/95 backdrop-blur-sm border-b border-gold-500/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-gold-500/20 to-gold-400/10 border border-gold-500/30 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-gold-400" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent">
                    Contact Us
                  </h2>
                  <p className="text-sm text-dark-400 mt-0.5">We'll get back to you as soon as possible</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-dark-400 hover:text-gold-300 hover:bg-gold-500/10 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="p-6">
              {submitStatus === 'success' ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="text-center py-8"
                >
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                    <CheckCircle className="w-8 h-8 text-emerald-400" />
                  </div>
                  <h3 className="text-xl font-semibold text-white mb-2">Message Sent!</h3>
                  <p className="text-dark-400">
                    Thank you for reaching out. We'll respond to your inquiry within 24-48 hours.
                  </p>
                </motion.div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Error message */}
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center gap-3"
                    >
                      <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />
                      <p className="text-rose-400 text-sm">{error}</p>
                    </motion.div>
                  )}

                  {/* Name & Email row */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="name" className="block text-sm font-medium text-gold-300/80 mb-1.5">
                        Name *
                      </label>
                      <input
                        id="name"
                        name="name"
                        type="text"
                        value={formData.name}
                        onChange={handleInputChange}
                        placeholder="Your name"
                        className="w-full px-4 py-2.5 rounded-xl bg-dark-800/50 border border-dark-700 hover:border-gold-500/30 text-white placeholder-dark-500 focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/50 transition-all text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="email" className="block text-sm font-medium text-gold-300/80 mb-1.5">
                        Email *
                      </label>
                      <input
                        id="email"
                        name="email"
                        type="email"
                        value={formData.email}
                        onChange={handleInputChange}
                        placeholder="your@email.com"
                        className="w-full px-4 py-2.5 rounded-xl bg-dark-800/50 border border-dark-700 hover:border-gold-500/30 text-white placeholder-dark-500 focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/50 transition-all text-sm"
                      />
                    </div>
                  </div>

                  {/* Category */}
                  <div>
                    <label htmlFor="category" className="block text-sm font-medium text-gold-300/80 mb-1.5">
                      Category
                    </label>
                    <select
                      id="category"
                      name="category"
                      value={formData.category}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-dark-800/50 border border-dark-700 hover:border-gold-500/30 text-white focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/50 transition-all text-sm"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Subject */}
                  <div>
                    <label htmlFor="subject" className="block text-sm font-medium text-gold-300/80 mb-1.5">
                      Subject *
                    </label>
                    <input
                      id="subject"
                      name="subject"
                      type="text"
                      value={formData.subject}
                      onChange={handleInputChange}
                      placeholder="Brief summary of your inquiry"
                      className="w-full px-4 py-2.5 rounded-xl bg-dark-800/50 border border-dark-700 hover:border-gold-500/30 text-white placeholder-dark-500 focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/50 transition-all text-sm"
                    />
                  </div>

                  {/* Message */}
                  <div>
                    <label htmlFor="message" className="block text-sm font-medium text-gold-300/80 mb-1.5">
                      Message *
                    </label>
                    <textarea
                      id="message"
                      name="message"
                      value={formData.message}
                      onChange={handleInputChange}
                      placeholder="Please describe your inquiry in detail..."
                      rows={5}
                      className="w-full px-4 py-3 rounded-xl bg-dark-800/50 border border-dark-700 hover:border-gold-500/30 text-white placeholder-dark-500 focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/50 transition-all text-sm resize-none"
                    />
                    <p className="mt-1 text-xs text-dark-500">{formData.message.length}/2000 characters</p>
                  </div>

                  {/* Attachments */}
                  <div>
                    <label className="block text-sm font-medium text-gold-300/80 mb-1.5">
                      Attachments (optional)
                    </label>
                    <div className="space-y-3">
                      {/* Upload button */}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full p-4 rounded-xl border-2 border-dashed border-dark-700 hover:border-gold-500/40 text-dark-400 hover:text-gold-300 transition-colors group"
                      >
                        <div className="flex flex-col items-center gap-2">
                          <Upload size={20} className="group-hover:text-gold-400 transition-colors" />
                          <span className="text-sm">Click to upload screenshots or files</span>
                          <span className="text-xs text-dark-500">JPG, PNG, GIF, WebP, PDF, TXT (max 10MB)</span>
                        </div>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/gif,image/webp,application/pdf,text/plain"
                        onChange={handleFileChange}
                        className="hidden"
                      />

                      {/* Attachment list */}
                      {formData.attachments.length > 0 && (
                        <div className="space-y-2">
                          {formData.attachments.map((file, index) => (
                            <div
                              key={index}
                              className="flex items-center gap-3 p-2 rounded-lg bg-dark-800/50 border border-dark-700"
                            >
                              {file.type.startsWith('image/') ? (
                                <Image size={16} className="text-gold-400" />
                              ) : (
                                <FileText size={16} className="text-gold-400" />
                              )}
                              <span className="flex-1 text-sm text-dark-300 truncate">
                                {file.name}
                              </span>
                              <span className="text-xs text-dark-500">
                                {(file.size / 1024).toFixed(1)} KB
                              </span>
                              <button
                                type="button"
                                onClick={() => removeAttachment(index)}
                                className="p-1 rounded hover:bg-dark-700 text-dark-400 hover:text-rose-400 transition-colors"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Submit button with gold styling */}
                  <div className="pt-2">
                    <Button
                      type="submit"
                      fullWidth
                      disabled={isSubmitting}
                      leftIcon={isSubmitting ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                      className="bg-gradient-to-r from-gold-500 via-gold-400 to-gold-500 hover:from-gold-400 hover:via-gold-300 hover:to-gold-400 text-dark-950 font-semibold shadow-glow-gold"
                    >
                      {isSubmitting ? 'Sending...' : 'Send Message'}
                    </Button>
                  </div>

                  {/* Contact info */}
                  <p className="text-center text-xs text-dark-500 mt-4">
                    You can also reach us directly at{' '}
                    <a href="mailto:dirhaven@gmail.com" className="text-gold-400 hover:text-gold-300 hover:underline">
                      dirhaven@gmail.com
                    </a>
                  </p>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default ContactModal
