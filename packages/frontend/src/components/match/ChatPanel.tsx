import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Send, X, Smile } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ChatMessage } from '@/stores/matchStore'

export interface ChatPanelProps {
  messages: ChatMessage[]
  isOpen: boolean
  onClose: () => void
  onSendMessage: (content: string) => void
  currentUserId?: string
  className?: string
}

const QUICK_REACTIONS = ['👋', '😂', '🔥', '❤️', '👍', '😮', '🎉', '💀']

export function ChatPanel({
  messages,
  isOpen,
  onClose,
  onSendMessage,
  currentUserId,
  className,
}: ChatPanelProps) {
  const [inputValue, setInputValue] = useState('')
  const [showReactions, setShowReactions] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Focus input when panel opens
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus()
    }
  }, [isOpen])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (inputValue.trim()) {
      onSendMessage(inputValue.trim())
      setInputValue('')
    }
  }

  const handleQuickReaction = (reaction: string) => {
    onSendMessage(reaction)
    setShowReactions(false)
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ x: '100%', opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className={cn(
            'fixed right-0 top-0 bottom-0 w-full sm:w-96 z-40',
            'flex flex-col',
            'bg-dark-900/95 backdrop-blur-xl border-l border-dark-700',
            className
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-dark-700">
            <h3 className="font-semibold text-white">Chat</h3>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={onClose}
              className="p-2 rounded-lg text-dark-400 hover:text-white hover:bg-dark-700 transition-colors"
            >
              <X size={20} />
            </motion.button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <AnimatePresence initial={false}>
              {messages.map((message) => (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={cn(
                    'flex',
                    message.type === 'system'
                      ? 'justify-center'
                      : message.senderId === currentUserId
                      ? 'justify-end'
                      : 'justify-start'
                  )}
                >
                  {message.type === 'system' ? (
                    <div className="px-3 py-1 rounded-full bg-dark-800 text-dark-400 text-xs">
                      {message.content}
                    </div>
                  ) : (
                    <div
                      className={cn(
                        'max-w-[80%] rounded-2xl px-4 py-2',
                        message.senderId === currentUserId
                          ? 'bg-primary-600 text-white rounded-br-sm'
                          : 'bg-dark-800 text-dark-100 rounded-bl-sm'
                      )}
                    >
                      {message.senderId !== currentUserId && (
                        <p className="text-xs text-primary-400 font-medium mb-1">
                          {message.senderName}
                        </p>
                      )}
                      <p className="text-sm break-words">{message.content}</p>
                      <p
                        className={cn(
                          'text-xs mt-1',
                          message.senderId === currentUserId
                            ? 'text-primary-200'
                            : 'text-dark-400'
                        )}
                      >
                        {new Date(message.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            <div ref={messagesEndRef} />
          </div>

          {/* Quick reactions */}
          <AnimatePresence>
            {showReactions && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="px-4 py-2 border-t border-dark-700"
              >
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {QUICK_REACTIONS.map((reaction) => (
                    <motion.button
                      key={reaction}
                      whileHover={{ scale: 1.2 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => handleQuickReaction(reaction)}
                      className="text-2xl p-2 rounded-lg hover:bg-dark-700 transition-colors"
                    >
                      {reaction}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-dark-700"
          >
            <div className="flex items-center gap-2">
              {/* Emoji button */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => setShowReactions(!showReactions)}
                className={cn(
                  'p-2 rounded-lg transition-colors',
                  showReactions
                    ? 'bg-primary-500/20 text-primary-400'
                    : 'text-dark-400 hover:text-white hover:bg-dark-700'
                )}
              >
                <Smile size={20} />
              </motion.button>

              {/* Text input */}
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 px-4 py-2 rounded-xl
                         bg-dark-800 border border-dark-600
                         text-dark-50 placeholder-dark-400
                         focus:outline-none focus:border-primary-500
                         transition-colors"
              />

              {/* Send button */}
              <motion.button
                type="submit"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                disabled={!inputValue.trim()}
                className={cn(
                  'p-2 rounded-lg transition-colors',
                  inputValue.trim()
                    ? 'bg-primary-600 text-white hover:bg-primary-500'
                    : 'bg-dark-700 text-dark-500 cursor-not-allowed'
                )}
              >
                <Send size={20} />
              </motion.button>
            </div>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default ChatPanel
