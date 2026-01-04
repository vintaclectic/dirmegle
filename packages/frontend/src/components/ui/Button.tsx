import { forwardRef, type ReactNode } from 'react'
import { motion, type HTMLMotionProps } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger' | 'outline'
  size?: 'sm' | 'md' | 'lg' | 'xl'
  loading?: boolean
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  fullWidth?: boolean
  children?: ReactNode
}

const variants = {
  primary: `bg-gradient-to-r from-primary-600 to-primary-500
            hover:from-primary-500 hover:to-primary-400
            text-white shadow-lg shadow-primary-500/25
            hover:shadow-xl hover:shadow-primary-500/40`,
  secondary: `bg-dark-800 border border-dark-600
              hover:bg-dark-700 hover:border-dark-500
              text-dark-100 shadow-lg`,
  accent: `bg-gradient-to-r from-accent-600 to-accent-500
           hover:from-accent-500 hover:to-accent-400
           text-white shadow-lg shadow-accent-500/25
           hover:shadow-xl hover:shadow-accent-500/40`,
  ghost: `text-dark-200 hover:text-white hover:bg-white/5`,
  danger: `bg-gradient-to-r from-rose-600 to-rose-500
           hover:from-rose-500 hover:to-rose-400
           text-white shadow-lg shadow-rose-500/25
           hover:shadow-xl hover:shadow-rose-500/40`,
  outline: `border-2 border-primary-500/50 text-primary-400
            hover:border-primary-400 hover:bg-primary-500/10
            hover:text-primary-300`,
}

const sizes = {
  sm: 'px-3 py-1.5 text-sm rounded-lg gap-1.5',
  md: 'px-5 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-6 py-3 text-base rounded-xl gap-2',
  xl: 'px-8 py-4 text-lg rounded-2xl gap-3',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      disabled,
      className,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <motion.button
        ref={ref}
        whileHover={{ scale: disabled || loading ? 1 : 1.02, y: disabled || loading ? 0 : -2 }}
        whileTap={{ scale: disabled || loading ? 1 : 0.98, y: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 17 }}
        disabled={disabled || loading}
        className={cn(
          'relative inline-flex items-center justify-center font-semibold',
          'transition-all duration-300 ease-out',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-dark-900',
          variants[variant],
          sizes[size],
          fullWidth && 'w-full',
          className
        )}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="animate-spin" size={size === 'sm' ? 14 : size === 'xl' ? 22 : 18} />
            <span className="ml-2">Loading...</span>
          </>
        ) : (
          <>
            {leftIcon && <span className="flex-shrink-0">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="flex-shrink-0">{rightIcon}</span>}
          </>
        )}

        {/* Shine effect on hover */}
        <motion.div
          className="absolute inset-0 rounded-inherit overflow-hidden pointer-events-none"
          initial={false}
        >
          <motion.div
            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full"
            whileHover={{ translateX: '200%' }}
            transition={{ duration: 0.6, ease: 'easeInOut' }}
          />
        </motion.div>
      </motion.button>
    )
  }
)

Button.displayName = 'Button'

export default Button
