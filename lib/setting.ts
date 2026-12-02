import db from '@/lib/db'
import { logger } from '@/lib/logger'
import { SETTING_DEFAULTS } from '@/lib/setting-defaults'
import { Prisma } from '@/prisma/generated/client'
import { SETTING_KEYS, SettingKey } from '@/constants/setting'
import { SETTING_SCHEMAS, SettingValues } from '@/schema/setting'

//! plain server module, not 'use server', so the security defaults never become a callable action

//* null or missing means global
export type SettingOptions = { userCode?: number | null }

//* stored fields over the defaults, so a missing or old field still reads
function parseSetting<K extends SettingKey>(key: K, value: Prisma.JsonValue | undefined): SettingValues[K] {
  const stored = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const parsed = SETTING_SCHEMAS[key].safeParse({ ...SETTING_DEFAULTS[key], ...stored })

  if (parsed.success) return parsed.data as SettingValues[K]

  logger.error(parsed.error, `[PARSE_SETTING_${key.toUpperCase()}_ERROR]:`)
  return SETTING_DEFAULTS[key]
}

export async function getSetting<K extends SettingKey>(key: K, options?: SettingOptions): Promise<SettingValues[K]> {
  try {
    //TODO: merge the user's own row over global once per-user settings exist
    const row = await db.setting.findFirst({ where: { userCode: null, key } })
    return parseSetting(key, row?.value)
  } catch (err: any) {
    logger.error(err, '[GET_SETTING_ERROR]:')
    return SETTING_DEFAULTS[key]
  }
}

export async function getSettings(options?: SettingOptions): Promise<SettingValues> {
  const keys = Object.values(SETTING_KEYS)

  try {
    //TODO: merge the user's own rows over global once per-user settings exist
    const rows = await db.setting.findMany({ where: { userCode: null, key: { in: keys } } })
    const entries = keys.map((key) => [key, parseSetting(key, rows.find((row) => row.key === key)?.value)])

    return Object.fromEntries(entries) as SettingValues
  } catch (err: any) {
    logger.error(err, '[GET_SETTINGS_ERROR]:')
    return SETTING_DEFAULTS
  }
}

//* true once the section was saved at least once
export async function hasSetting(key: SettingKey) {
  try {
    const count = await db.setting.count({ where: { userCode: null, key } })
    return count > 0
  } catch (err: any) {
    logger.error(err, '[HAS_SETTING_ERROR]:')
    return false
  }
}

//! nulls are distinct in the unique index, so find first instead of upsert
export async function saveSetting<K extends SettingKey>(
  tx: Prisma.TransactionClient,
  key: K,
  value: SettingValues[K],
  options: SettingOptions & { updatedBy: number }
) {
  const userCode = options.userCode ?? null
  const data = { value: value as Prisma.InputJsonValue, updatedBy: options.updatedBy }

  const existing = await tx.setting.findFirst({ where: { userCode, key } })

  if (existing) return tx.setting.update({ where: { id: existing.id }, data })

  return tx.setting.create({ data: { ...data, userCode, key } })
}

//* only editors see the default password
export function redactSettings<T extends Partial<SettingValues>>(values: T, canEdit: boolean): T {
  const security = values[SETTING_KEYS.SECURITY]

  if (canEdit || !security) return values

  return { ...values, [SETTING_KEYS.SECURITY]: { ...security, defaultUserPassword: '' } }
}
