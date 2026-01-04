import { forwardRef, type InputHTMLAttributes, type ReactNode, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Eye, EyeOff, AlertCircle, Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  success?: boolean
  hint?: string
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  variant?: 'default' | 'filled' | 'outline'
}

const variants = {
  default: `bg-dark-800/50 border-dark-600 focus:border-primary-500 focus:ring-primary-500/20`,
  filled: `bg-dark-800 border-transparent focus:border-primary-500 focus:ring-primary-500/20`,
  outline: `bg-transparent border-dark-500 focus:border-primary-500 focus:ring-primary-500/20`,
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      success,
      hint,
      leftIcon,
      rightIcon,
      variant = 'default',
      type,
      className,
      ...props
    },
    ref
  ) => {
    const [showPassword, setShowPassword] = useState(false)
    const [isFocused, setIsFocused] = useState(false)

    const isPassword = type === 'password'
    const inputType = isPassword && showPassword ? 'text' : type

    return (
      <div className="w-full">
        {label && (
          <motion.label
            initial={false}
            animate={{
              color: error ? '#f87171' : isFocused ? '#a78bfa' : '#94a3b8',
            }}
            className="block text-sm font-medium mb-2 transition-colors"
          >
            {label}
          </motion.label>
        )}

        <div className="relative">
          {/* Left Icon */}
          {leftIcon && (
            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-dark-400 pointer-events-none">
              {leftIcon}
            </div>
          )}

          {/* Input */}
          <input
            ref={ref}
            type={inputType}
            onFocus={(e) => {
              setIsFocused(true)
              props.onFocus?.(e)
            }}
            onBlur={(e) => {
              setIsFocused(false)
              props.onBlur?.(e)
            }}
            className={cn(
              'w-full px-4 py-3 rounded-xl border',
              'text-dark-50 placeholder-dark-400',
              'focus:outline-none focus:ring-2',
              'transition-all duration-300 ease-out',
              variants[variant],
              leftIcon && 'pl-12',
              (rightIcon || isPassword || error || success) && 'pr-12',
              error && 'border-red-500 focus:border-red-500 focus:ring-red-500/20',
              success && 'border-emerald-500 focus:border-emerald-500 focus:ring-emerald-500/20',
              className
            )}
            style={{
              borderColor: error
                ? '#f87171'
                : success
                ? '#34d399'
                : isFocused
                ? '#8B5CF6'
                : undefined,
            }}
            {...props}
          />

          {/* Right side icons */}
          <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
            {/* Status icons */}
            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="text-red-400"
                >
                  <AlertCircle size={18} />
                </motion.div>
              )}
              {success && !error && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="text-emerald-400"
                >
                  <Check size={18} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Password toggle */}
            {isPassword && (
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-dark-400 hover:text-dark-200 transition-colors focus:outline-none"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            )}

            {/* Custom right icon */}
            {rightIcon && !isPassword && <div className="text-dark-400">{rightIcon}</div>}
          </div>

          {/* Focus ring animation */}
          <motion.div
            initial={false}
            animate={{
              opacity: isFocused ? 1 : 0,
              scale: isFocused ? 1 : 0.95,
            }}
            className="absolute inset-0 rounded-xl pointer-events-none"
            style={{
              boxShadow: error
                ? '0 0 0 3px rgba(248, 113, 113, 0.1)'
                : success
                ? '0 0 0 3px rgba(52, 211, 153, 0.1)'
                : '0 0 0 3px rgba(139, 92, 246, 0.1)',
            }}
          />
        </div>

        {/* Error/Hint messages */}
        <AnimatePresence mode="wait">
          {error && (
            <motion.p
              initial={{ opacity: 0, y: -10, height: 0 }}
              animate={{ opacity: 1, y: 0, height: 'auto' }}
              exit={{ opacity: 0, y: -10, height: 0 }}
              className="text-sm text-red-400 mt-2"
            >
              {error}
            </motion.p>
          )}
          {hint && !error && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-sm text-dark-400 mt-2"
            >
              {hint}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    )
  }
)

Input.displayName = 'Input'

export default Input
