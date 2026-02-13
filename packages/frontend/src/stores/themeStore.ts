import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface ColorShades {
  50: string
  100: string
  200: string
  300: string
  400: string
  500: string
  600: string
  700: string
  800: string
  900: string
  950: string
}

export interface ThemeColors {
  primary: ColorShades
  accent: ColorShades
  gold: ColorShades
  dark: ColorShades
}

export interface ThemePreset {
  id: string
  name: string
  colors: Partial<ThemeColors>
  preview: {
    primary: string
    accent: string
    gold: string
    background: string
  }
}

// Default color palettes matching tailwind config
const defaultColors: ThemeColors = {
  primary: {
    50: '#f5f3ff',
    100: '#ede9fe',
    200: '#ddd6fe',
    300: '#c4b5fd',
    400: '#a78bfa',
    500: '#8B5CF6',
    600: '#7c3aed',
    700: '#6d28d9',
    800: '#5b21b6',
    900: '#4c1d95',
    950: '#2e1065',
  },
  accent: {
    50: '#ecfeff',
    100: '#cffafe',
    200: '#a5f3fc',
    300: '#67e8f9',
    400: '#22d3ee',
    500: '#06B6D4',
    600: '#0891b2',
    700: '#0e7490',
    800: '#155e75',
    900: '#164e63',
    950: '#083344',
  },
  gold: {
    50: '#fffef7',
    100: '#fefce8',
    200: '#fef08a',
    300: '#fde047',
    400: '#facc15',
    500: '#eab308',
    600: '#ca8a04',
    700: '#a16207',
    800: '#854d0e',
    900: '#713f12',
    950: '#422006',
  },
  dark: {
    50: '#f8fafc',
    100: '#f1f5f9',
    200: '#e2e8f0',
    300: '#cbd5e1',
    400: '#94a3b8',
    500: '#64748b',
    600: '#475569',
    700: '#334155',
    800: '#1e293b',
    900: '#0f172a',
    950: '#020617',
  },
}

// Preset themes
export const themePresets: ThemePreset[] = [
  {
    id: 'default',
    name: 'Royal Gold',
    colors: defaultColors,
    preview: {
      primary: '#8B5CF6',
      accent: '#06B6D4',
      gold: '#eab308',
      background: '#020617',
    },
  },
  {
    id: 'emerald-dream',
    name: 'Emerald Dream',
    colors: {
      primary: {
        50: '#ecfdf5',
        100: '#d1fae5',
        200: '#a7f3d0',
        300: '#6ee7b7',
        400: '#34d399',
        500: '#10b981',
        600: '#059669',
        700: '#047857',
        800: '#065f46',
        900: '#064e3b',
        950: '#022c22',
      },
      gold: {
        50: '#f0fdf4',
        100: '#dcfce7',
        200: '#bbf7d0',
        300: '#86efac',
        400: '#4ade80',
        500: '#22c55e',
        600: '#16a34a',
        700: '#15803d',
        800: '#166534',
        900: '#14532d',
        950: '#052e16',
      },
    },
    preview: {
      primary: '#10b981',
      accent: '#06B6D4',
      gold: '#22c55e',
      background: '#020617',
    },
  },
  {
    id: 'rose-gold',
    name: 'Rose Gold',
    colors: {
      primary: {
        50: '#fff1f2',
        100: '#ffe4e6',
        200: '#fecdd3',
        300: '#fda4af',
        400: '#fb7185',
        500: '#f43f5e',
        600: '#e11d48',
        700: '#be123c',
        800: '#9f1239',
        900: '#881337',
        950: '#4c0519',
      },
      gold: {
        50: '#fff7ed',
        100: '#ffedd5',
        200: '#fed7aa',
        300: '#fdba74',
        400: '#fb923c',
        500: '#f97316',
        600: '#ea580c',
        700: '#c2410c',
        800: '#9a3412',
        900: '#7c2d12',
        950: '#431407',
      },
    },
    preview: {
      primary: '#f43f5e',
      accent: '#06B6D4',
      gold: '#f97316',
      background: '#020617',
    },
  },
  {
    id: 'ocean-blue',
    name: 'Ocean Blue',
    colors: {
      primary: {
        50: '#eff6ff',
        100: '#dbeafe',
        200: '#bfdbfe',
        300: '#93c5fd',
        400: '#60a5fa',
        500: '#3b82f6',
        600: '#2563eb',
        700: '#1d4ed8',
        800: '#1e40af',
        900: '#1e3a8a',
        950: '#172554',
      },
      accent: {
        50: '#f0f9ff',
        100: '#e0f2fe',
        200: '#bae6fd',
        300: '#7dd3fc',
        400: '#38bdf8',
        500: '#0ea5e9',
        600: '#0284c7',
        700: '#0369a1',
        800: '#075985',
        900: '#0c4a6e',
        950: '#082f49',
      },
      gold: {
        50: '#f0f9ff',
        100: '#e0f2fe',
        200: '#bae6fd',
        300: '#7dd3fc',
        400: '#38bdf8',
        500: '#0ea5e9',
        600: '#0284c7',
        700: '#0369a1',
        800: '#075985',
        900: '#0c4a6e',
        950: '#082f49',
      },
    },
    preview: {
      primary: '#3b82f6',
      accent: '#0ea5e9',
      gold: '#0ea5e9',
      background: '#020617',
    },
  },
  {
    id: 'midnight-purple',
    name: 'Midnight Purple',
    colors: {
      primary: {
        50: '#faf5ff',
        100: '#f3e8ff',
        200: '#e9d5ff',
        300: '#d8b4fe',
        400: '#c084fc',
        500: '#a855f7',
        600: '#9333ea',
        700: '#7e22ce',
        800: '#6b21a8',
        900: '#581c87',
        950: '#3b0764',
      },
      gold: {
        50: '#fdf4ff',
        100: '#fae8ff',
        200: '#f5d0fe',
        300: '#f0abfc',
        400: '#e879f9',
        500: '#d946ef',
        600: '#c026d3',
        700: '#a21caf',
        800: '#86198f',
        900: '#701a75',
        950: '#4a044e',
      },
    },
    preview: {
      primary: '#a855f7',
      accent: '#06B6D4',
      gold: '#d946ef',
      background: '#020617',
    },
  },
  {
    id: 'sunset-orange',
    name: 'Sunset Orange',
    colors: {
      primary: {
        50: '#fff7ed',
        100: '#ffedd5',
        200: '#fed7aa',
        300: '#fdba74',
        400: '#fb923c',
        500: '#f97316',
        600: '#ea580c',
        700: '#c2410c',
        800: '#9a3412',
        900: '#7c2d12',
        950: '#431407',
      },
      gold: {
        50: '#fefce8',
        100: '#fef9c3',
        200: '#fef08a',
        300: '#fde047',
        400: '#facc15',
        500: '#eab308',
        600: '#ca8a04',
        700: '#a16207',
        800: '#854d0e',
        900: '#713f12',
        950: '#422006',
      },
    },
    preview: {
      primary: '#f97316',
      accent: '#06B6D4',
      gold: '#eab308',
      background: '#020617',
    },
  },
  {
    id: 'cyber-neon',
    name: 'Cyber Neon',
    colors: {
      primary: {
        50: '#f0fdfa',
        100: '#ccfbf1',
        200: '#99f6e4',
        300: '#5eead4',
        400: '#2dd4bf',
        500: '#14b8a6',
        600: '#0d9488',
        700: '#0f766e',
        800: '#115e59',
        900: '#134e4a',
        950: '#042f2e',
      },
      accent: {
        50: '#fdf4ff',
        100: '#fae8ff',
        200: '#f5d0fe',
        300: '#f0abfc',
        400: '#e879f9',
        500: '#d946ef',
        600: '#c026d3',
        700: '#a21caf',
        800: '#86198f',
        900: '#701a75',
        950: '#4a044e',
      },
      gold: {
        50: '#f0fdfa',
        100: '#ccfbf1',
        200: '#99f6e4',
        300: '#5eead4',
        400: '#2dd4bf',
        500: '#14b8a6',
        600: '#0d9488',
        700: '#0f766e',
        800: '#115e59',
        900: '#134e4a',
        950: '#042f2e',
      },
    },
    preview: {
      primary: '#14b8a6',
      accent: '#d946ef',
      gold: '#14b8a6',
      background: '#020617',
    },
  },
  {
    id: 'crimson-night',
    name: 'Crimson Night',
    colors: {
      primary: {
        50: '#fef2f2',
        100: '#fee2e2',
        200: '#fecaca',
        300: '#fca5a5',
        400: '#f87171',
        500: '#ef4444',
        600: '#dc2626',
        700: '#b91c1c',
        800: '#991b1b',
        900: '#7f1d1d',
        950: '#450a0a',
      },
      gold: {
        50: '#fef2f2',
        100: '#fee2e2',
        200: '#fecaca',
        300: '#fca5a5',
        400: '#f87171',
        500: '#ef4444',
        600: '#dc2626',
        700: '#b91c1c',
        800: '#991b1b',
        900: '#7f1d1d',
        950: '#450a0a',
      },
      dark: {
        50: '#f8fafc',
        100: '#f1f5f9',
        200: '#e2e8f0',
        300: '#cbd5e1',
        400: '#94a3b8',
        500: '#64748b',
        600: '#475569',
        700: '#1f1f1f',
        800: '#171717',
        900: '#0a0a0a',
        950: '#030303',
      },
    },
    preview: {
      primary: '#ef4444',
      accent: '#06B6D4',
      gold: '#ef4444',
      background: '#030303',
    },
  },
]

interface ThemeState {
  colors: ThemeColors
  activePresetId: string | null
  customColors: Partial<ThemeColors>

  // Actions
  setPreset: (presetId: string) => void
  setCustomColor: (
    palette: keyof ThemeColors,
    shade: keyof ColorShades,
    color: string
  ) => void
  setFullPalette: (palette: keyof ThemeColors, colors: ColorShades) => void
  resetToDefault: () => void
  applyColors: () => void
}

// Generate shades from a base color (500)
export function generateShades(baseColor: string): ColorShades {
  const hex = baseColor.replace('#', '')
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)

  const lighten = (value: number, amount: number) =>
    Math.min(255, Math.round(value + (255 - value) * amount))

  const darken = (value: number, amount: number) =>
    Math.max(0, Math.round(value * (1 - amount)))

  const toHex = (r: number, g: number, b: number) =>
    `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`

  return {
    50: toHex(lighten(r, 0.95), lighten(g, 0.95), lighten(b, 0.95)),
    100: toHex(lighten(r, 0.9), lighten(g, 0.9), lighten(b, 0.9)),
    200: toHex(lighten(r, 0.7), lighten(g, 0.7), lighten(b, 0.7)),
    300: toHex(lighten(r, 0.5), lighten(g, 0.5), lighten(b, 0.5)),
    400: toHex(lighten(r, 0.25), lighten(g, 0.25), lighten(b, 0.25)),
    500: baseColor,
    600: toHex(darken(r, 0.15), darken(g, 0.15), darken(b, 0.15)),
    700: toHex(darken(r, 0.3), darken(g, 0.3), darken(b, 0.3)),
    800: toHex(darken(r, 0.45), darken(g, 0.45), darken(b, 0.45)),
    900: toHex(darken(r, 0.6), darken(g, 0.6), darken(b, 0.6)),
    950: toHex(darken(r, 0.8), darken(g, 0.8), darken(b, 0.8)),
  }
}

// Apply CSS variables to document
function applyCSSVariables(colors: ThemeColors) {
  const root = document.documentElement

  Object.entries(colors).forEach(([palette, shades]) => {
    Object.entries(shades as ColorShades).forEach(([shade, color]) => {
      const colorValue = color as string
      root.style.setProperty(`--color-${palette}-${shade}`, colorValue)

      // Convert hex to RGB for Tailwind opacity utilities
      const hex = colorValue.replace('#', '')
      const r = parseInt(hex.slice(0, 2), 16)
      const g = parseInt(hex.slice(2, 4), 16)
      const b = parseInt(hex.slice(4, 6), 16)
      root.style.setProperty(`--color-${palette}-${shade}-rgb`, `${r} ${g} ${b}`)
    })
  })
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      colors: defaultColors,
      activePresetId: 'default',
      customColors: {},

      setPreset: (presetId: string) => {
        const preset = themePresets.find(p => p.id === presetId)
        if (preset) {
          const newColors = {
            ...defaultColors,
            ...preset.colors,
          }
          set({
            colors: newColors,
            activePresetId: presetId,
            customColors: {},
          })
          applyCSSVariables(newColors)
        }
      },

      setCustomColor: (palette, shade, color) => {
        const { colors, customColors } = get()
        const updatedPalette = {
          ...colors[palette],
          [shade]: color,
        }
        const newColors = {
          ...colors,
          [palette]: updatedPalette,
        }
        const newCustomColors = {
          ...customColors,
          [palette]: {
            ...(customColors[palette] || {}),
            [shade]: color,
          },
        }
        set({
          colors: newColors,
          customColors: newCustomColors,
          activePresetId: null, // Mark as custom
        })
        applyCSSVariables(newColors)
      },

      setFullPalette: (palette, newPaletteColors) => {
        const { colors } = get()
        const newColors = {
          ...colors,
          [palette]: newPaletteColors,
        }
        set({
          colors: newColors,
          activePresetId: null,
        })
        applyCSSVariables(newColors)
      },

      resetToDefault: () => {
        set({
          colors: defaultColors,
          activePresetId: 'default',
          customColors: {},
        })
        applyCSSVariables(defaultColors)
      },

      applyColors: () => {
        const { colors } = get()
        applyCSSVariables(colors)
      },
    }),
    {
      name: 'dirmegle-theme',
      onRehydrateStorage: () => (state) => {
        // Apply saved colors on load
        if (state?.colors) {
          applyCSSVariables(state.colors)
        }
      },
    }
  )
)

export default useThemeStore
