import { THEME_PALETTE, THEME_PALETTE_HUES, ThemePaletteHue } from '@/constants/theme-palette'

//* every color the theme drives, one preset fills them all
export type ThemeColors = {
  primary: string
  sidebarBackground: string
  sidebarText: string
  sidebarAccent: string
  loadingBar: string
  highlight: string
  signinPanel: string
  signinAccent: string
}

export type ThemePreset = { label: string; colors: ThemeColors }

//* the app's original colors and the default preset, so nothing changes until another one is saved
const NAVY_COLORS: ThemeColors = {
  primary: '#1447e6',
  sidebarBackground: '#162456',
  sidebarText: '#ffffff',
  sidebarAccent: '#8ec5ff',
  loadingBar: '#1447e6',
  highlight: '#1447e6',
  signinPanel: '#0b1d5c',
  signinAccent: '#8ec5ff'
}

//* dark shades for panels, light ones for text and accents on them
const toHueColors = (hue: ThemePaletteHue): ThemeColors => ({
  primary: THEME_PALETTE[hue]['700'],
  sidebarBackground: THEME_PALETTE[hue]['950'],
  sidebarText: '#ffffff',
  sidebarAccent: THEME_PALETTE[hue]['300'],
  loadingBar: THEME_PALETTE[hue]['500'],
  highlight: THEME_PALETTE[hue]['400'],
  signinPanel: THEME_PALETTE[hue]['950'],
  signinAccent: THEME_PALETTE[hue]['300']
})

export const THEME_DEFAULT_PRESET = 'navy'

//* plain names people pick from, the palette names stay in code
const HUE_LABELS: Record<ThemePaletteHue, string> = {
  slate: 'Slate',
  zinc: 'Graphite',
  stone: 'Stone',
  red: 'Crimson',
  orange: 'Sunset',
  amber: 'Amber',
  yellow: 'Gold',
  lime: 'Lime',
  green: 'Forest',
  emerald: 'Emerald',
  teal: 'Teal',
  cyan: 'Lagoon',
  sky: 'Sky',
  blue: 'Ocean',
  indigo: 'Indigo',
  violet: 'Violet',
  purple: 'Grape',
  fuchsia: 'Orchid',
  pink: 'Blossom',
  rose: 'Rose'
}

export const THEME_PRESETS: Record<string, ThemePreset> = {
  [THEME_DEFAULT_PRESET]: { label: 'Navy', colors: NAVY_COLORS },
  ...Object.fromEntries(THEME_PALETTE_HUES.map((hue) => [hue, { label: HUE_LABELS[hue], colors: toHueColors(hue) }]))
}

export const THEME_PRESET_KEYS = Object.keys(THEME_PRESETS) as [string, ...string[]]

//* an unknown key, e.g. a preset removed later, falls back to the default
export function getThemePresetColors(preset: string) {
  return (THEME_PRESETS[preset] ?? THEME_PRESETS[THEME_DEFAULT_PRESET]).colors
}
