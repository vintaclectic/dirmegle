import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Send, Smile, MessageCircle, Lock, ShieldAlert, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DraggablePanel } from '@/components/ui/DraggablePanel'
import type { ChatMessage } from '@/stores/matchStore'

export interface ChatPanelProps {
  messages: ChatMessage[]
  isOpen: boolean
  onClose: () => void
  onSendMessage: (content: string) => void
  currentUserId?: string
  className?: string
  /** Whether E2EE is active for the current session */
  e2eeActive?: boolean
}

const QUICK_REACTIONS = ['\u{1F44B}', '\u{1F602}', '\u{1F525}', '\u2764\uFE0F', '\u{1F44D}', '\u{1F62E}', '\u{1F389}', '\u{1F480}']

export function ChatPanel({
  messages,
  isOpen,
  onClose,
  onSendMessage,
  currentUserId,
  e2eeActive = false,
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
      // Small delay to let the panel render first
      setTimeout(() => inputRef.current?.focus(), 100)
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

  if (!isOpen) return null

  return (
    <DraggablePanel
      id="chat-panel"
      title="Chat"
      icon={<MessageCircle size={14} className="text-primary-400" />}
      visible={isOpen}
      onClose={onClose}
      defaultSize={{ width: 360, height: Math.min(480, window.innerHeight - 200) }}
      minSize={{ width: 280, height: 300 }}
      maxSize={{ width: 600, height: 800 }}
      defaultPosition={{
        x: Math.max(20, window.innerWidth - 380),
        y: 80,
      }}
      resizable
      showMinimize
      contentClassName="flex flex-col overflow-hidden"
    >
      {/* E2EE status indicator */}
      <div
        className={cn(
          'flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b shrink-0',
          e2eeActive
            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
            : 'bg-dark-800/50 border-dark-700/50 text-dark-500'
        )}
      >
        {e2eeActive ? (
          <>
            <ShieldCheck size={12} />
            <span>End-to-end encrypted</span>
          </>
        ) : (
          <>
            <ShieldAlert size={12} />
            <span>Not encrypted</span>
          </>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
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
                    'max-w-[80%] rounded-2xl px-3 py-2',
                    message.senderId === currentUserId
                      ? 'bg-primary-600 text-white rounded-br-sm'
                      : 'bg-dark-800 text-dark-100 rounded-bl-sm',
                    message.decryptionError && 'border border-red-500/30'
                  )}
                >
                  {message.senderId !== currentUserId && (
                    <p className="text-xs text-primary-400 font-medium mb-0.5">
                      {message.senderName}
                    </p>
                  )}
                  {message.decryptionError ? (
                    <p className="text-sm break-words text-red-300 italic">
                      Failed to decrypt message
                    </p>
                  ) : (
                    <p className="text-sm break-words">{message.content}</p>
                  )}
                  <div
                    className={cn(
                      'flex items-center gap-1 mt-0.5',
                      message.senderId === currentUserId
                        ? 'text-primary-200 justify-end'
                        : 'text-dark-400'
                    )}
                  >
                    <span className="text-xs">
                      {new Date(message.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {message.encrypted && (
                      <Lock
                        size={10}
                        className={cn(
                          message.senderId === currentUserId
                            ? 'text-primary-200/70'
                            : 'text-emerald-500/70'
                        )}
                      />
                    )}
                  </div>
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
            className="px-3 py-1.5 border-t border-dark-700/50"
          >
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_REACTIONS.map((reaction) => (
                <motion.button
                  key={reaction}
                  whileHover={{ scale: 1.2 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => handleQuickReaction(reaction)}
                  className="text-xl p-1.5 rounded-lg hover:bg-dark-700 transition-colors"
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
        className="p-3 border-t border-dark-700/50"
      >
        <div className="flex items-center gap-2">
          {/* Emoji button */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setShowReactions(!showReactions)}
            className={cn(
              'p-1.5 rounded-lg transition-colors shrink-0',
              showReactions
                ? 'bg-primary-500/20 text-primary-400'
                : 'text-dark-400 hover:text-white hover:bg-dark-700'
            )}
          >
            <Smile size={18} />
          </motion.button>

          {/* Text input */}
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={e2eeActive ? 'Encrypted message...' : 'Type a message...'}
            className="flex-1 px-3 py-1.5 rounded-xl text-sm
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
              'p-1.5 rounded-lg transition-colors shrink-0',
              inputValue.trim()
                ? 'bg-primary-600 text-white hover:bg-primary-500'
                : 'bg-dark-700 text-dark-500 cursor-not-allowed'
            )}
          >
            <Send size={18} />
          </motion.button>
        </div>
      </form>
    </DraggablePanel>
  )
}

export default ChatPanel
