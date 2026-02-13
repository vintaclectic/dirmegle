import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  Palette,
  RotateCcw,
  Check,
  Copy,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Pipette,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import {
  useThemeStore,
  themePresets,
  generateShades,
  type ColorShades,
  type ThemeColors,
} from '@/stores/themeStore'

interface AppearanceModalProps {
  isOpen: boolean
  onClose: () => void
}

// Color conversion utilities
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : null
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('')
}

function hexToHsl(hex: string): { h: number; s: number; l: number } | null {
  const rgb = hexToRgb(hex)
  if (!rgb) return null

  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255

  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6
        break
      case g:
        h = ((b - r) / d + 2) / 6
        break
      case b:
        h = ((r - g) / d + 4) / 6
        break
    }
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  }
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100
  l /= 100

  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0
  let g = 0
  let b = 0

  if (0 <= h && h < 60) {
    r = c; g = x; b = 0
  } else if (60 <= h && h < 120) {
    r = x; g = c; b = 0
  } else if (120 <= h && h < 180) {
    r = 0; g = c; b = x
  } else if (180 <= h && h < 240) {
    r = 0; g = x; b = c
  } else if (240 <= h && h < 300) {
    r = x; g = 0; b = c
  } else if (300 <= h && h < 360) {
    r = c; g = 0; b = x
  }

  return rgbToHex(
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255)
  )
}

// Color Picker Component
interface ColorPickerProps {
  color: string
  onChange: (color: string) => void
  label: string
}

function ColorPicker({ color, onChange, label }: ColorPickerProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [hexInput, setHexInput] = useState(color)
  const [rgbInput, setRgbInput] = useState(() => {
    const rgb = hexToRgb(color)
    return rgb ? rgb : { r: 0, g: 0, b: 0 }
  })
  const [hslInput, setHslInput] = useState(() => {
    const hsl = hexToHsl(color)
    return hsl ? hsl : { h: 0, s: 0, l: 0 }
  })
  const [copied, setCopied] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hueCanvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    setHexInput(color)
    const rgb = hexToRgb(color)
    if (rgb) setRgbInput(rgb)
    const hsl = hexToHsl(color)
    if (hsl) setHslInput(hsl)
  }, [color])

  // Draw color picker gradient
  useEffect(() => {
    if (!isExpanded) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const width = canvas.width
    const height = canvas.height

    // Create saturation gradient (left white to right full color)
    const satGradient = ctx.createLinearGradient(0, 0, width, 0)
    satGradient.addColorStop(0, '#ffffff')
    satGradient.addColorStop(1, hslToHex(hslInput.h, 100, 50))

    ctx.fillStyle = satGradient
    ctx.fillRect(0, 0, width, height)

    // Create lightness gradient (top transparent to bottom black)
    const lightGradient = ctx.createLinearGradient(0, 0, 0, height)
    lightGradient.addColorStop(0, 'rgba(0,0,0,0)')
    lightGradient.addColorStop(1, '#000000')

    ctx.fillStyle = lightGradient
    ctx.fillRect(0, 0, width, height)
  }, [isExpanded, hslInput.h])

  // Draw hue slider
  useEffect(() => {
    if (!isExpanded) return
    const canvas = hueCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const width = canvas.width
    const height = canvas.height

    const gradient = ctx.createLinearGradient(0, 0, width, 0)
    for (let i = 0; i <= 360; i += 30) {
      gradient.addColorStop(i / 360, hslToHex(i, 100, 50))
    }

    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)
  }, [isExpanded])

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const s = Math.round((x / canvas.width) * 100)
    const l = Math.round(100 - (y / canvas.height) * 100)
    const newColor = hslToHex(hslInput.h, s, l)
    onChange(newColor)
  }

  const handleHueClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = hueCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const h = Math.round((x / canvas.width) * 360)
    const newColor = hslToHex(h, hslInput.s, hslInput.l)
    onChange(newColor)
    setHslInput(prev => ({ ...prev, h }))
  }

  const handleHexChange = (value: string) => {
    setHexInput(value)
    if (/^#[0-9A-Fa-f]{6}$/.test(value)) {
      onChange(value)
    }
  }

  const handleRgbChange = (channel: 'r' | 'g' | 'b', value: number) => {
    const clamped = Math.max(0, Math.min(255, value))
    const newRgb = { ...rgbInput, [channel]: clamped }
    setRgbInput(newRgb)
    onChange(rgbToHex(newRgb.r, newRgb.g, newRgb.b))
  }

  const handleHslChange = (channel: 'h' | 's' | 'l', value: number) => {
    const max = channel === 'h' ? 360 : 100
    const clamped = Math.max(0, Math.min(max, value))
    const newHsl = { ...hslInput, [channel]: clamped }
    setHslInput(newHsl)
    onChange(hslToHex(newHsl.h, newHsl.s, newHsl.l))
  }

  const copyToClipboard = () => {
    navigator.clipboard.writeText(color)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="space-y-2">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-3 rounded-xl bg-dark-800/50 hover:bg-dark-800 border border-dark-700 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-lg border-2 border-dark-600 shadow-inner"
            style={{ backgroundColor: color }}
          />
          <div className="text-left">
            <div className="text-sm font-medium text-white">{label}</div>
            <div className="text-xs text-dark-400 font-mono">{color}</div>
          </div>
        </div>
        <motion.div
          animate={{ rotate: isExpanded ? 90 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronRight size={18} className="text-dark-400" />
        </motion.div>
      </button>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="p-4 rounded-xl bg-dark-800/30 border border-dark-700 space-y-4">
              {/* Color Canvas */}
              <div className="relative">
                <canvas
                  ref={canvasRef}
                  width={240}
                  height={140}
                  className="w-full h-[140px] rounded-lg cursor-crosshair"
                  onClick={handleCanvasClick}
                />
                {/* Position indicator */}
                <div
                  className="absolute w-4 h-4 border-2 border-white rounded-full shadow-lg pointer-events-none -translate-x-1/2 -translate-y-1/2"
                  style={{
                    left: `${hslInput.s}%`,
                    top: `${100 - hslInput.l}%`,
                    backgroundColor: color,
                  }}
                />
              </div>

              {/* Hue Slider */}
              <div className="relative">
                <canvas
                  ref={hueCanvasRef}
                  width={240}
                  height={16}
                  className="w-full h-4 rounded-lg cursor-pointer"
                  onClick={handleHueClick}
                />
                <div
                  className="absolute top-0 w-2 h-full bg-white rounded border border-dark-600 shadow -translate-x-1/2 pointer-events-none"
                  style={{ left: `${(hslInput.h / 360) * 100}%` }}
                />
              </div>

              {/* Input Fields */}
              <div className="grid grid-cols-3 gap-2">
                {/* HEX */}
                <div>
                  <label className="text-xs text-dark-400 mb-1 block">HEX</label>
                  <input
                    type="text"
                    value={hexInput}
                    onChange={(e) => handleHexChange(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs font-mono bg-dark-900 border border-dark-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
                  />
                </div>

                {/* RGB */}
                <div className="col-span-2">
                  <label className="text-xs text-dark-400 mb-1 block">RGB</label>
                  <div className="flex gap-1">
                    {(['r', 'g', 'b'] as const).map((channel) => (
                      <input
                        key={channel}
                        type="number"
                        min={0}
                        max={255}
                        value={rgbInput[channel]}
                        onChange={(e) => handleRgbChange(channel, parseInt(e.target.value) || 0)}
                        className="w-full px-2 py-1.5 text-xs font-mono bg-dark-900 border border-dark-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* HSL */}
              <div>
                <label className="text-xs text-dark-400 mb-1 block">HSL</label>
                <div className="flex gap-1">
                  <div className="flex-1">
                    <input
                      type="number"
                      min={0}
                      max={360}
                      value={hslInput.h}
                      onChange={(e) => handleHslChange('h', parseInt(e.target.value) || 0)}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-dark-900 border border-dark-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
                      placeholder="H"
                    />
                  </div>
                  <div className="flex-1">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={hslInput.s}
                      onChange={(e) => handleHslChange('s', parseInt(e.target.value) || 0)}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-dark-900 border border-dark-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
                      placeholder="S"
                    />
                  </div>
                  <div className="flex-1">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={hslInput.l}
                      onChange={(e) => handleHslChange('l', parseInt(e.target.value) || 0)}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-dark-900 border border-dark-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
                      placeholder="L"
                    />
                  </div>
                </div>
              </div>

              {/* Copy button */}
              <button
                onClick={copyToClipboard}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-dark-700 hover:bg-dark-600 text-dark-300 hover:text-white transition-colors text-xs"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied!' : 'Copy Color'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// Preset Card Component
interface PresetCardProps {
  preset: typeof themePresets[0]
  isActive: boolean
  onClick: () => void
}

function PresetCard({ preset, isActive, onClick }: PresetCardProps) {
  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={cn(
        'relative p-3 rounded-xl border transition-all',
        isActive
          ? 'border-gold-500 bg-gold-500/10 shadow-glow-gold'
          : 'border-dark-700 bg-dark-800/50 hover:border-dark-600 hover:bg-dark-800'
      )}
    >
      {/* Color preview */}
      <div className="flex gap-1.5 mb-2">
        <div
          className="w-6 h-6 rounded-md"
          style={{ backgroundColor: preset.preview.primary }}
        />
        <div
          className="w-6 h-6 rounded-md"
          style={{ backgroundColor: preset.preview.accent }}
        />
        <div
          className="w-6 h-6 rounded-md"
          style={{ backgroundColor: preset.preview.gold }}
        />
      </div>

      <div className="text-left">
        <div className="text-sm font-medium text-white">{preset.name}</div>
      </div>

      {isActive && (
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="absolute top-2 right-2 w-5 h-5 rounded-full bg-gold-500 flex items-center justify-center"
        >
          <Check size={12} className="text-dark-950" />
        </motion.div>
      )}
    </motion.button>
  )
}

// Main Modal Component
export function AppearanceModal({ isOpen, onClose }: AppearanceModalProps) {
  const { colors, activePresetId, setPreset, setCustomColor, setFullPalette, resetToDefault } = useThemeStore()
  const [activeTab, setActiveTab] = useState<'presets' | 'customize'>('presets')
  const [expandedPalette, setExpandedPalette] = useState<keyof ThemeColors | null>(null)

  // Lock body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  const handleQuickColorChange = (palette: keyof ThemeColors, color: string) => {
    const shades = generateShades(color)
    setFullPalette(palette, shades)
  }

  const colorPalettes: { key: keyof ThemeColors; label: string; description: string }[] = [
    { key: 'primary', label: 'Primary', description: 'Main brand color for buttons, links, highlights' },
    { key: 'accent', label: 'Accent', description: 'Secondary color for emphasis and contrast' },
    { key: 'gold', label: 'Gold', description: 'Premium accents, karma, achievements' },
    { key: 'dark', label: 'Background', description: 'Dark theme background shades' },
  ]

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-dark-950/80 backdrop-blur-sm z-[99998]"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', duration: 0.5 }}
            className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[600px] md:max-h-[85vh] bg-dark-900 rounded-2xl border border-dark-700 shadow-2xl z-[99999] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-dark-700">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-gold-500 to-primary-500 flex items-center justify-center">
                  <Palette size={20} className="text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Appearance</h2>
                  <p className="text-sm text-dark-400">Customize your visual experience</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-dark-400 hover:text-white hover:bg-dark-800 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-dark-700">
              {(['presets', 'customize'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'flex-1 px-4 py-3 text-sm font-medium transition-colors relative',
                    activeTab === tab
                      ? 'text-gold-400'
                      : 'text-dark-400 hover:text-white'
                  )}
                >
                  {tab === 'presets' ? 'Theme Presets' : 'Custom Colors'}
                  {activeTab === tab && (
                    <motion.div
                      layoutId="tab-indicator"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-gold-500"
                    />
                  )}
                </button>
              ))}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-5">
              {activeTab === 'presets' ? (
                <div className="space-y-4">
                  <p className="text-sm text-dark-400">
                    Choose a pre-designed theme or create your own
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    {themePresets.map((preset) => (
                      <PresetCard
                        key={preset.id}
                        preset={preset}
                        isActive={activePresetId === preset.id}
                        onClick={() => setPreset(preset.id)}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Quick Color Pickers */}
                  <div>
                    <h3 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                      <Sparkles size={16} className="text-gold-400" />
                      Quick Color Selection
                    </h3>
                    <p className="text-xs text-dark-400 mb-4">
                      Pick a base color and we'll generate the full palette for you
                    </p>

                    <div className="grid grid-cols-2 gap-4">
                      {colorPalettes.map(({ key, label, description }) => (
                        <div key={key} className="space-y-2">
                          <label className="text-sm text-white font-medium">{label}</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={colors[key][500]}
                              onChange={(e) => handleQuickColorChange(key, e.target.value)}
                              className="w-12 h-10 rounded-lg cursor-pointer bg-transparent border-2 border-dark-600"
                            />
                            <input
                              type="text"
                              value={colors[key][500]}
                              onChange={(e) => {
                                if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value)) {
                                  handleQuickColorChange(key, e.target.value)
                                }
                              }}
                              className="flex-1 px-3 py-2 text-sm font-mono bg-dark-800 border border-dark-600 rounded-lg text-white focus:outline-none focus:border-primary-500"
                            />
                          </div>
                          <p className="text-xs text-dark-500">{description}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Advanced Color Controls */}
                  <div>
                    <h3 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                      <Pipette size={16} className="text-primary-400" />
                      Advanced Controls
                    </h3>
                    <p className="text-xs text-dark-400 mb-4">
                      Fine-tune individual shades for each color palette
                    </p>

                    <div className="space-y-3">
                      {colorPalettes.map(({ key, label }) => (
                        <div key={key}>
                          <button
                            onClick={() => setExpandedPalette(expandedPalette === key ? null : key)}
                            className="w-full flex items-center justify-between p-3 rounded-xl bg-dark-800/50 hover:bg-dark-800 border border-dark-700 transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex gap-0.5">
                                {[300, 500, 700].map((shade) => (
                                  <div
                                    key={shade}
                                    className="w-4 h-6 first:rounded-l last:rounded-r"
                                    style={{ backgroundColor: colors[key][shade as keyof ColorShades] }}
                                  />
                                ))}
                              </div>
                              <span className="text-sm font-medium text-white">{label} Palette</span>
                            </div>
                            <motion.div
                              animate={{ rotate: expandedPalette === key ? 180 : 0 }}
                              transition={{ duration: 0.2 }}
                            >
                              <ChevronDown size={18} className="text-dark-400" />
                            </motion.div>
                          </button>

                          <AnimatePresence>
                            {expandedPalette === key && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="pt-3 grid grid-cols-2 gap-2">
                                  {([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const).map((shade) => (
                                    <ColorPicker
                                      key={shade}
                                      color={colors[key][shade]}
                                      onChange={(newColor) => setCustomColor(key, shade, newColor)}
                                      label={`${label} ${shade}`}
                                    />
                                  ))}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Live Preview */}
                  <div>
                    <h3 className="text-sm font-medium text-white mb-3">Live Preview</h3>
                    <div className="p-4 rounded-xl bg-dark-800/50 border border-dark-700 space-y-4">
                      {/* Buttons */}
                      <div className="flex flex-wrap gap-2">
                        <button
                          className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors"
                          style={{ backgroundColor: colors.primary[500] }}
                        >
                          Primary Button
                        </button>
                        <button
                          className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors"
                          style={{ backgroundColor: colors.accent[500] }}
                        >
                          Accent Button
                        </button>
                        <button
                          className="px-4 py-2 rounded-lg text-sm font-medium text-dark-900 transition-colors"
                          style={{ backgroundColor: colors.gold[500] }}
                        >
                          Gold Button
                        </button>
                      </div>

                      {/* Text samples */}
                      <div className="space-y-1">
                        <p style={{ color: colors.primary[400] }}>Primary text color</p>
                        <p style={{ color: colors.accent[400] }}>Accent text color</p>
                        <p style={{ color: colors.gold[400] }}>Gold text color</p>
                      </div>

                      {/* Card preview */}
                      <div
                        className="p-3 rounded-lg border"
                        style={{
                          backgroundColor: colors.dark[800],
                          borderColor: colors.gold[500] + '33',
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="w-10 h-10 rounded-lg"
                            style={{
                              background: `linear-gradient(135deg, ${colors.gold[400]}, ${colors.primary[500]})`,
                            }}
                          />
                          <div>
                            <div
                              className="font-medium"
                              style={{ color: colors.gold[300] }}
                            >
                              Sample Card
                            </div>
                            <div
                              className="text-sm"
                              style={{ color: colors.dark[400] }}
                            >
                              Preview with your colors
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between p-5 border-t border-dark-700 bg-dark-900/50">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<RotateCcw size={16} />}
                onClick={resetToDefault}
                className="text-dark-400 hover:text-white"
              >
                Reset to Default
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Check size={16} />}
                onClick={onClose}
                className="bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-400 hover:to-gold-500"
              >
                Done
              </Button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

export default AppearanceModal
