import { Icon, Icons } from '@/components/icons'
import { PERMISSIONS_CODES } from '@/constants/permission'
import { THEME_DEFAULT_PRESET } from '@/constants/theme-presets'

//* one key per settings section, also the upload reference id for its images
export const SETTING_KEYS = {
  APP: 'app',
  SIGNIN: 'signin',
  THEME: 'theme',
  SECURITY: 'security'
} as const

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS]

//* references is a tab with no setting row behind it
export const SETTING_REFERENCES_TAB = 'references'

export type SettingTabKey = SettingKey | typeof SETTING_REFERENCES_TAB

export type SettingTab = {
  key: SettingTabKey
  label: string
  description: string
  icon: Icon
  //* the permission that shows this tab
  subject: string
}

//* nav order on the settings page
export const SETTING_TABS: SettingTab[] = [
  {
    key: SETTING_KEYS.APP,
    label: 'General',
    description: 'App name, company, logo, and mark',
    icon: Icons.settings,
    subject: PERMISSIONS_CODES.SETTINGS
  },
  {
    key: SETTING_KEYS.SIGNIN,
    label: 'Sign-in Page',
    description: 'Text shown on the sign-in page',
    icon: Icons.login,
    subject: PERMISSIONS_CODES.SETTINGS
  },
  {
    key: SETTING_KEYS.THEME,
    label: 'Theme',
    description: 'Brand colors across the app',
    icon: Icons.palette,
    subject: PERMISSIONS_CODES.SETTINGS
  },
  {
    key: SETTING_REFERENCES_TAB,
    label: 'References',
    description: 'Standard values used across the system',
    icon: Icons.library,
    subject: PERMISSIONS_CODES.REFERENCES
  },
  {
    key: SETTING_KEYS.SECURITY,
    label: 'Security',
    description: 'Default password and sign-in lockout',
    icon: Icons.shieldCheck,
    subject: PERMISSIONS_CODES.SETTINGS
  }
]

//* fields that hold a settings attachment id
export const SETTING_IMAGE_FIELDS = {
  [SETTING_KEYS.APP]: ['logoId', 'markId']
} as const satisfies Partial<Record<SettingKey, readonly string[]>>

//* public, the sign-in page shows them before there is a session
export const SETTINGS_APP_LOGO_URL = '/api/settings/app-logo'
export const SETTINGS_APP_MARK_URL = '/api/settings/app-mark'

export const SETTING_MIN_SIGNIN_ATTEMPTS = 1
export const SETTING_MAX_SIGNIN_ATTEMPTS = 20
export const SETTING_MAX_SIGNIN_KEY_POINTS = 8
export const SETTING_MAX_SIGNIN_OFFICES = 6

export const SETTING_HEX_COLOR_REGEX = /^#[0-9a-f]{6}$/i

//* the default preset keeps the original colors until another one is saved
export const SETTING_THEME_DEFAULTS = { preset: THEME_DEFAULT_PRESET }
