import { createContext } from 'react'

import { AppSettingForm } from '@/schema/setting'

export const AppSettingsContext = createContext<AppSettingForm | null>(null)
