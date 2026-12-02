'use client'

import { AppSettingsContext } from '@/contexts/app-settings'
import { AppSettingForm } from '@/schema/setting'

type AppSettingsProviderProps = { value: AppSettingForm; children: React.ReactNode }

//* `value` comes from the server layout, `router.refresh()` after a save re-renders it
export default function AppSettingsProvider({ value, children }: AppSettingsProviderProps) {
  return <AppSettingsContext.Provider value={value}>{children}</AppSettingsContext.Provider>
}
