import { z } from 'zod'

import { optionalString } from '@/schema/common'
import { THEME_PRESET_KEYS } from '@/constants/theme-presets'
import {
  SETTING_KEYS,
  SETTING_MAX_SIGNIN_ATTEMPTS,
  SETTING_MAX_SIGNIN_KEY_POINTS,
  SETTING_MAX_SIGNIN_OFFICES,
  SETTING_MIN_SIGNIN_ATTEMPTS
} from '@/constants/setting'

//* a settings attachment id, empty means no image
const imageId = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? v : null))

const labelItem = z.object({ label: z.string().trim().min(1, { message: 'Label is required' }) })

export const appSettingFormSchema = z.object({
  name: z.string().trim().min(1, { message: 'Name is required' }),
  fullName: z.string().trim().min(1, { message: 'Full name is required' }),
  description: optionalString,
  company: z.string().trim().min(1, { message: 'Company is required' }),
  sidebarSubtitle: z.string().trim().min(1, { message: 'Sidebar subtitle is required' }),
  logoId: imageId,
  markId: imageId
})

export const signinSettingFormSchema = z.object({
  eyebrow: optionalString,
  title: z.string().trim().min(1, { message: 'Title is required' }),
  titleHighlight: optionalString,
  description: optionalString,
  keyPoints: z.array(labelItem).max(SETTING_MAX_SIGNIN_KEY_POINTS, { message: `At most ${SETTING_MAX_SIGNIN_KEY_POINTS} key points` }),
  offices: z.array(labelItem).max(SETTING_MAX_SIGNIN_OFFICES, { message: `At most ${SETTING_MAX_SIGNIN_OFFICES} offices` }),
  tagLine: optionalString
})

//* one preset drives every theme color, so a theme can only be one of the readable presets
export const themeSettingFormSchema = z.object({
  preset: z.enum(THEME_PRESET_KEYS, { message: 'Pick a theme' })
})

export const securitySettingFormSchema = z.object({
  defaultUserPassword: z.string().min(8, { message: 'Password must be at least 8 characters' }),
  signinMaxAttempts: z.coerce
    .number({ error: 'Sign-in attempts is required' })
    .int()
    .min(SETTING_MIN_SIGNIN_ATTEMPTS, { message: `At least ${SETTING_MIN_SIGNIN_ATTEMPTS} attempt` })
    .max(SETTING_MAX_SIGNIN_ATTEMPTS, { message: `At most ${SETTING_MAX_SIGNIN_ATTEMPTS} attempts` })
})

export type AppSettingForm = z.infer<typeof appSettingFormSchema>
export type SigninSettingForm = z.infer<typeof signinSettingFormSchema>
export type ThemeSettingForm = z.infer<typeof themeSettingFormSchema>
export type SecuritySettingForm = z.infer<typeof securitySettingFormSchema>

export const SETTING_SCHEMAS = {
  [SETTING_KEYS.APP]: appSettingFormSchema,
  [SETTING_KEYS.SIGNIN]: signinSettingFormSchema,
  [SETTING_KEYS.THEME]: themeSettingFormSchema,
  [SETTING_KEYS.SECURITY]: securitySettingFormSchema
} as const

export type SettingValues = {
  [SETTING_KEYS.APP]: AppSettingForm
  [SETTING_KEYS.SIGNIN]: SigninSettingForm
  [SETTING_KEYS.THEME]: ThemeSettingForm
  [SETTING_KEYS.SECURITY]: SecuritySettingForm
}

//* each key brings its own value schema
export const upsertSettingFormSchema = z.discriminatedUnion('key', [
  z.object({ key: z.literal(SETTING_KEYS.APP), value: appSettingFormSchema }),
  z.object({ key: z.literal(SETTING_KEYS.SIGNIN), value: signinSettingFormSchema }),
  z.object({ key: z.literal(SETTING_KEYS.THEME), value: themeSettingFormSchema }),
  z.object({ key: z.literal(SETTING_KEYS.SECURITY), value: securitySettingFormSchema })
])

export type UpsertSettingForm = z.infer<typeof upsertSettingFormSchema>
