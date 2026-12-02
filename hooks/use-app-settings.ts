import { useContext } from 'react'

import { AppSettingsContext } from '@/contexts/app-settings'

export function useAppSettings() {
  const appSettings = useContext(AppSettingsContext)

  if (!appSettings) throw new Error('useAppSettings must be used inside AppSettingsProvider')

  return appSettings
}
