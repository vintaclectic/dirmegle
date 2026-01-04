import { cn } from '@/lib/utils'

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  className?: string
  showText?: boolean
}

const sizes = {
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
  '2xl': 'w-24 h-24',
}

const textSizes = {
  sm: 'text-lg',
  md: 'text-xl',
  lg: 'text-2xl',
  xl: 'text-3xl',
  '2xl': 'text-4xl',
}

export function Logo({ size = 'md', className, showText = true }: LogoProps) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <img
        src="/dirmegle_icon_128.png"
        alt="Dirmegle"
        className={cn(sizes[size], 'object-contain')}
      />
      {showText && (
        <span className={cn('font-bold text-white', textSizes[size])}>
          Dirmegle
        </span>
      )}
    </div>
  )
}

export function LogoIcon({ size = 'md', className }: Omit<LogoProps, 'showText'>) {
  return (
    <img
      src="/dirmegle_icon_128.png"
      alt="Dirmegle"
      className={cn(sizes[size], 'object-contain', className)}
    />
  )
}

export default Logo
