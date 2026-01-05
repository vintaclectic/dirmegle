import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { motion, type HTMLMotionProps } from 'framer-motion'
import { cn } from '@/lib/utils'

export interface CardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  variant?: 'default' | 'glass' | 'solid' | 'outline' | 'glow'
  padding?: 'none' | 'sm' | 'md' | 'lg'
  hoverable?: boolean
  children?: ReactNode
}

const variants = {
  default: `bg-dark-900/80 border border-dark-700`,
  glass: `bg-gradient-to-br from-white/10 to-white/5 backdrop-blur-xl border border-white/10`,
  solid: `bg-dark-800 border border-dark-700`,
  outline: `bg-transparent border-2 border-dark-600`,
  glow: `bg-dark-900/80 border border-primary-500/30 shadow-glow`,
}

const paddings = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  (
    {
      variant = 'default',
      padding = 'md',
      hoverable = false,
      className,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <motion.div
        ref={ref}
        whileHover={
          hoverable
            ? {
                y: -4,
                transition: { type: 'spring', stiffness: 300, damping: 20 },
              }
            : undefined
        }
        className={cn(
          'rounded-2xl shadow-xl',
          'transition-shadow duration-300',
          variants[variant],
          paddings[padding],
          hoverable && 'cursor-pointer hover:shadow-2xl hover:border-primary-500/20',
          className
        )}
        {...props}
      >
        {children}
      </motion.div>
    )
  }
)

Card.displayName = 'Card'

export interface CardHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ReactNode
  description?: string
  action?: ReactNode
}

export const CardHeader = forwardRef<HTMLDivElement, CardHeaderProps>(
  ({ title, description, action, className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn('flex items-start justify-between mb-4', className)}
        {...props}
      >
        <div>
          {title && (
            <h3 className="text-lg font-semibold text-dark-50">{title}</h3>
          )}
          {description && (
            <p className="text-sm text-dark-400 mt-1">{description}</p>
          )}
          {children}
        </div>
        {action && <div>{action}</div>}
      </div>
    )
  }
)

CardHeader.displayName = 'CardHeader'

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    return <div ref={ref} className={cn('', className)} {...props} />
  }
)

CardContent.displayName = 'CardContent'

export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn('flex items-center justify-end gap-3 mt-6 pt-4 border-t border-dark-700', className)}
        {...props}
      />
    )
  }
)

CardFooter.displayName = 'CardFooter'

export default Card
