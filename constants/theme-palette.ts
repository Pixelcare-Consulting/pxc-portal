//! generated from tailwindcss v4 theme.css (oklch to hex), regenerate instead of editing by hand
//* the hues and shades the theme presets offer
export const THEME_PALETTE_HUES = [
  'slate',
  'zinc',
  'stone',
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose'
] as const

export type ThemePaletteHue = (typeof THEME_PALETTE_HUES)[number]
export type ThemePaletteShade = '200' | '300' | '400' | '500' | '700' | '950'

export const THEME_PALETTE: Record<ThemePaletteHue, Record<ThemePaletteShade, string>> = {
  slate: { '200': '#e2e8f0', '300': '#cad5e2', '400': '#90a1b9', '500': '#62748e', '700': '#314158', '950': '#020618' },
  zinc: { '200': '#e4e4e7', '300': '#d4d4d8', '400': '#9f9fa9', '500': '#71717b', '700': '#3f3f46', '950': '#09090b' },
  stone: { '200': '#e7e5e4', '300': '#d6d3d1', '400': '#a6a09b', '500': '#79716b', '700': '#44403b', '950': '#0c0a09' },
  red: { '200': '#ffc9c9', '300': '#ffa2a2', '400': '#ff6467', '500': '#fb2c36', '700': '#c10007', '950': '#460809' },
  orange: { '200': '#ffd6a7', '300': '#ffb86a', '400': '#ff8904', '500': '#ff6900', '700': '#ca3500', '950': '#441306' },
  amber: { '200': '#fee685', '300': '#ffd230', '400': '#ffb900', '500': '#fe9a00', '700': '#bb4d00', '950': '#461901' },
  yellow: { '200': '#fff085', '300': '#ffdf20', '400': '#fdc700', '500': '#f0b100', '700': '#a65f00', '950': '#432004' },
  lime: { '200': '#d8f999', '300': '#bbf451', '400': '#9ae600', '500': '#7ccf00', '700': '#497d00', '950': '#192e03' },
  green: { '200': '#b9f8cf', '300': '#7bf1a8', '400': '#05df72', '500': '#00c950', '700': '#008236', '950': '#032e15' },
  emerald: { '200': '#a4f4cf', '300': '#5ee9b5', '400': '#00d492', '500': '#00bc7d', '700': '#007a55', '950': '#002c22' },
  teal: { '200': '#96f7e4', '300': '#46ecd5', '400': '#00d5be', '500': '#00bba7', '700': '#00786f', '950': '#022f2e' },
  cyan: { '200': '#a2f4fd', '300': '#53eafd', '400': '#00d3f2', '500': '#00b8db', '700': '#007595', '950': '#053345' },
  sky: { '200': '#b8e6fe', '300': '#74d4ff', '400': '#00bcff', '500': '#00a6f4', '700': '#0069a8', '950': '#052f4a' },
  blue: { '200': '#bedbff', '300': '#8ec5ff', '400': '#51a2ff', '500': '#2b7fff', '700': '#1447e6', '950': '#162456' },
  indigo: { '200': '#c6d2ff', '300': '#a3b3ff', '400': '#7c86ff', '500': '#615fff', '700': '#432dd7', '950': '#1e1a4d' },
  violet: { '200': '#ddd6ff', '300': '#c4b4ff', '400': '#a684ff', '500': '#8e51ff', '700': '#7008e7', '950': '#2f0d68' },
  purple: { '200': '#e9d4ff', '300': '#dab2ff', '400': '#c27aff', '500': '#ad46ff', '700': '#8200db', '950': '#3c0366' },
  fuchsia: { '200': '#f6cfff', '300': '#f4a8ff', '400': '#ed6aff', '500': '#e12afb', '700': '#a800b7', '950': '#4b004f' },
  pink: { '200': '#fccee8', '300': '#fda5d5', '400': '#fb64b6', '500': '#f6339a', '700': '#c6005c', '950': '#510424' },
  rose: { '200': '#ffccd3', '300': '#ffa1ad', '400': '#ff637e', '500': '#ff2056', '700': '#c70036', '950': '#4d0218' }
}
