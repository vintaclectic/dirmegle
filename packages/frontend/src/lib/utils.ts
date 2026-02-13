import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M'
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K'
  }
  return num.toString()
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function randomId(): string {
  return Math.random().toString(36).substring(2, 9)
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export type TierType = 'newbie' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master' | 'legend'

export const tierColors: Record<TierType, { bg: string; text: string; border: string; glow: string }> = {
  newbie: {
    bg: 'bg-dark-500/20',
    text: 'text-dark-300',
    border: 'border-dark-500/30',
    glow: 'shadow-dark-500/20',
  },
  bronze: {
    bg: 'bg-amber-900/20',
    text: 'text-amber-500',
    border: 'border-amber-500/30',
    glow: 'shadow-amber-500/20',
  },
  silver: {
    bg: 'bg-gray-500/20',
    text: 'text-gray-300',
    border: 'border-gray-400/30',
    glow: 'shadow-gray-400/20',
  },
  gold: {
    bg: 'bg-yellow-500/20',
    text: 'text-yellow-400',
    border: 'border-yellow-400/30',
    glow: 'shadow-yellow-400/20',
  },
  platinum: {
    bg: 'bg-cyan-500/20',
    text: 'text-cyan-300',
    border: 'border-cyan-400/30',
    glow: 'shadow-cyan-400/20',
  },
  diamond: {
    bg: 'bg-blue-500/20',
    text: 'text-blue-400',
    border: 'border-blue-400/30',
    glow: 'shadow-blue-400/20',
  },
  master: {
    bg: 'bg-purple-500/20',
    text: 'text-purple-400',
    border: 'border-purple-400/30',
    glow: 'shadow-purple-400/20',
  },
  legend: {
    bg: 'bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-purple-500/20',
    text: 'text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-rose-400 to-purple-400',
    border: 'border-purple-400/30',
    glow: 'shadow-purple-400/20',
  },
}

export const modeConfigs = {
  solo: { label: 'Solo', description: '1v1 random matching', participants: 2 },
  duo: { label: 'Duo', description: '2v2 group chat', participants: 4 },
  trio: { label: 'Trio', description: '3v3 social session', participants: 6 },
  party: { label: 'Party', description: 'Up to 12 people', participants: 12 },
}

export type MatchMode = keyof typeof modeConfigs
