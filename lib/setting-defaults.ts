import { APP_CONFIG } from '@/constants/config'
import { SETTING_KEYS, SETTING_THEME_DEFAULTS } from '@/constants/setting'
import { SettingValues } from '@/schema/setting'

//! server only, keep it out of anything a client component imports
export const DEFAULT_USER_PASSWORD = 'P!xelcare'

//* used when a section has no row or a field is missing
export const SETTING_DEFAULTS: SettingValues = {
  [SETTING_KEYS.APP]: {
    name: APP_CONFIG.name,
    fullName: APP_CONFIG.fullName,
    description: APP_CONFIG.description,
    company: APP_CONFIG.company,
    sidebarSubtitle: APP_CONFIG.sidebarSubtitle,
    logoId: null,
    markId: null
  },
  [SETTING_KEYS.SIGNIN]: {
    eyebrow: APP_CONFIG.signin.eyebrow,
    title: APP_CONFIG.signin.title,
    titleHighlight: APP_CONFIG.signin.titleHighlight,
    description: APP_CONFIG.signin.description,
    keyPoints: APP_CONFIG.signin.keyPoints.map((label) => ({ label })),
    offices: APP_CONFIG.signin.offices.map((label) => ({ label })),
    tagLine: APP_CONFIG.signin.tagLine
  },
  [SETTING_KEYS.THEME]: SETTING_THEME_DEFAULTS,
  [SETTING_KEYS.SECURITY]: { defaultUserPassword: DEFAULT_USER_PASSWORD, signinMaxAttempts: 5 }
}
