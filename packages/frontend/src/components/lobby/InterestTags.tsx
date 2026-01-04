import { motion, AnimatePresence } from 'framer-motion'
import { X, Plus, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface InterestTagsProps {
  selectedInterests: string[]
  onToggleInterest: (interest: string) => void
  maxSelections?: number
  className?: string
}

const INTEREST_CATEGORIES = {
  'Gaming': ['Gaming', 'Esports', 'Indie Games', 'RPGs', 'FPS', 'Strategy', 'Mobile Games'],
  'Music': ['Music', 'Hip Hop', 'Electronic', 'Rock', 'Pop', 'Jazz', 'Classical'],
  'Entertainment': ['Movies', 'Anime', 'TV Shows', 'K-Pop', 'Memes', 'Comedy'],
  'Lifestyle': ['Fitness', 'Travel', 'Food', 'Fashion', 'Art', 'Photography'],
  'Tech': ['Tech', 'Programming', 'AI', 'Crypto', 'Startups', 'Design'],
  'Social': ['Dating', 'Making Friends', 'Study Buddy', 'Language Exchange'],
}

const FEATURED_INTERESTS = ['Gaming', 'Music', 'Anime', 'Tech', 'Making Friends']

export function InterestTags({
  selectedInterests,
  onToggleInterest,
  maxSelections = 5,
  className,
}: InterestTagsProps) {
  const isMaxSelected = selectedInterests.length >= maxSelections

  return (
    <div className={cn('space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-dark-100">
          Select Your Interests
        </h3>
        <span className="text-sm text-dark-400">
          {selectedInterests.length}/{maxSelections} selected
        </span>
      </div>

      {/* Featured interests */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="w-4 h-4 text-primary-400" />
          <span className="text-sm font-medium text-primary-400">Featured</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {FEATURED_INTERESTS.map((interest) => (
            <InterestChip
              key={interest}
              interest={interest}
              isSelected={selectedInterests.includes(interest)}
              isDisabled={isMaxSelected && !selectedInterests.includes(interest)}
              onToggle={() => onToggleInterest(interest)}
              featured
            />
          ))}
        </div>
      </div>

      {/* Categories */}
      {Object.entries(INTEREST_CATEGORIES).map(([category, interests]) => (
        <div key={category}>
          <h4 className="text-sm font-medium text-dark-400 mb-3">{category}</h4>
          <div className="flex flex-wrap gap-2">
            {interests.map((interest) => (
              <InterestChip
                key={interest}
                interest={interest}
                isSelected={selectedInterests.includes(interest)}
                isDisabled={isMaxSelected && !selectedInterests.includes(interest)}
                onToggle={() => onToggleInterest(interest)}
              />
            ))}
          </div>
        </div>
      ))}

      {/* Selected tags summary */}
      <AnimatePresence>
        {selectedInterests.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="pt-4 border-t border-dark-700"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-dark-200">Your selections:</span>
              <button
                onClick={() => selectedInterests.forEach(onToggleInterest)}
                className="text-sm text-dark-400 hover:text-dark-200 transition-colors"
              >
                Clear all
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectedInterests.map((interest) => (
                <motion.button
                  key={interest}
                  layout
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  whileHover={{ scale: 1.05 }}
                  onClick={() => onToggleInterest(interest)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full
                           bg-primary-500/20 text-primary-300 text-sm font-medium
                           border border-primary-500/30 hover:bg-primary-500/30 transition-colors"
                >
                  {interest}
                  <X size={14} />
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

interface InterestChipProps {
  interest: string
  isSelected: boolean
  isDisabled: boolean
  onToggle: () => void
  featured?: boolean
}

function InterestChip({
  interest,
  isSelected,
  isDisabled,
  onToggle,
  featured = false,
}: InterestChipProps) {
  return (
    <motion.button
      whileHover={!isDisabled ? { scale: 1.05 } : undefined}
      whileTap={!isDisabled ? { scale: 0.95 } : undefined}
      onClick={() => !isDisabled && onToggle()}
      disabled={isDisabled}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium',
        'border transition-all duration-200',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
        isSelected
          ? 'bg-primary-500/20 text-primary-300 border-primary-500/50'
          : 'bg-dark-800/50 text-dark-300 border-dark-600 hover:border-dark-500',
        featured && !isSelected && 'border-primary-500/20',
        isDisabled && !isSelected && 'opacity-50 cursor-not-allowed'
      )}
    >
      {isSelected ? <X size={14} /> : <Plus size={14} />}
      {interest}
    </motion.button>
  )
}

export default InterestTags
