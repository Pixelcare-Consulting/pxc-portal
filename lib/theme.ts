import { SETTING_HEX_COLOR_REGEX } from '@/constants/setting'
import { ThemeColors } from '@/constants/theme-presets'

//* client safe, the theme tab previews with these too

export const THEME_DARK_TEXT = '#0a0a0a'
export const THEME_LIGHT_TEXT = '#ffffff'
export const THEME_PAGE_BACKGROUND = '#ffffff'

//* wcag minimums, normal text and large text or icons
export const THEME_MIN_TEXT_CONTRAST = 4.5
export const THEME_MIN_UI_CONTRAST = 3

function toLinear(channel: number) {
  const value = channel / 255
  return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
}

export function getRelativeLuminance(hex: string) {
  const value = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((start) => toLinear(parseInt(value.slice(start, start + 2), 16)))

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

//* 1 to 21, higher is easier to read
export function getContrastRatio(a: string, b: string) {
  const [light, dark] = [getRelativeLuminance(a), getRelativeLuminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

//* white or near black, whichever reads better on the color
export function getForegroundFor(hex: string) {
  return getContrastRatio(hex, THEME_LIGHT_TEXT) >= getContrastRatio(hex, THEME_DARK_TEXT) ? THEME_LIGHT_TEXT : THEME_DARK_TEXT
}

type ThemeContrastCheck = { field: keyof ThemeColors; against: keyof ThemeColors | 'page'; min: number }

//* pairs a preset has to keep readable
const THEME_CONTRAST_CHECKS: ThemeContrastCheck[] = [
  { field: 'sidebarText', against: 'sidebarBackground', min: THEME_MIN_TEXT_CONTRAST },
  { field: 'sidebarAccent', against: 'sidebarBackground', min: THEME_MIN_UI_CONTRAST },
  { field: 'primary', against: 'page', min: THEME_MIN_UI_CONTRAST },
  { field: 'signinAccent', against: 'signinPanel', min: THEME_MIN_UI_CONTRAST }
]

//* true when every pair is readable, presets that fail are left out of the picker
export function isThemeReadable(colors: ThemeColors) {
  return THEME_CONTRAST_CHECKS.every(({ field, against, min }) => {
    const background = against === 'page' ? THEME_PAGE_BACKGROUND : colors[against]
    return getContrastRatio(colors[field], background) >= min
  })
}

//* :root overrides for a saved theme, derived vars in globals.css follow these
export function buildThemeCss(colors: ThemeColors) {
  //! only validated hex goes into the style tag
  Object.values(colors).forEach((value) => {
    if (!SETTING_HEX_COLOR_REGEX.test(value)) throw new Error(`Invalid theme color: ${value}`)
  })

  const vars: Record<string, string> = {
    '--primary': colors.primary,
    '--primary-foreground': getForegroundFor(colors.primary),
    '--ring': `color-mix(in oklch, ${colors.primary} 60%, transparent)`,
    '--chart-1': `color-mix(in oklch, ${colors.primary}, white 60%)`,
    '--chart-2': `color-mix(in oklch, ${colors.primary}, white 30%)`,
    '--chart-3': colors.primary,
    '--chart-4': `color-mix(in oklch, ${colors.primary}, black 20%)`,
    '--chart-5': `color-mix(in oklch, ${colors.primary}, black 40%)`,
    '--sidebar': colors.sidebarBackground,
    '--sidebar-foreground': colors.sidebarText,
    '--sidebar-brand-accent': colors.sidebarAccent,
    '--loading-bar': colors.loadingBar,
    '--highlight': colors.highlight,
    '--signin-panel': colors.signinPanel,
    '--signin-panel-foreground': getForegroundFor(colors.signinPanel),
    '--signin-accent': colors.signinAccent
  }

  return `:root{${Object.entries(vars)
    .map(([name, value]) => `${name}:${value};`)
    .join('')}}`
}
