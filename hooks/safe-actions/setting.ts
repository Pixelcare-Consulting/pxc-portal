import { useAction } from 'next-safe-action/hooks'
import { useEffect } from 'react'

import { getSettingClient } from '@/actions/setting'
import { SettingKey } from '@/constants/setting'
import { SettingValues } from '@/schema/setting'

export function useSetting<K extends SettingKey>(key: K, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getSettingClient)

  useEffect(() => {
    execute({ key })
  }, [key, ...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading,
    data: (result.data as SettingValues[K] | undefined) ?? null,
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}
