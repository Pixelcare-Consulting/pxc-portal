import { useEffect } from 'react'
import { useAction } from 'next-safe-action/hooks'

import { getDataTableRefCommonsSvrClient, getRefCommonsClient, getRefCountsClient } from '@/actions/references'
import { SafeActionHook } from '@/types/safe-action'
import { DataTableParams } from '@/schema/data-table'
import { RefCommonKey } from '@/types/references'

export function useRefCommons(key: RefCommonKey, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getRefCommonsClient)

  useEffect(() => {
    execute({ key })
  }, [...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading,
    data: result.data ?? [],
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}

//* one fetch for the whole hub, `data` is keyed by reference url, so a card looks up its own count
export function useRefCounts(dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getRefCountsClient)

  useEffect(() => {
    execute()
  }, [...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading,
    data: result.data ?? {},
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}

export function useDataTableRefCommonSvr(key: RefCommonKey, params: DataTableParams, hook: SafeActionHook, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getDataTableRefCommonsSvrClient)

  useEffect(() => {
    execute({ key, ...params })
  }, [
    params.page,
    params.perPage,
    params?.globalFilter,
    JSON.stringify(params?.sorting),
    JSON.stringify(params?.columnFilters),
    params?.isShowDeleted,
    ...(dependencies || [])
  ])

  //* set data and row count when data is available
  useEffect(() => {
    const { data } = result
    hook.setData(data?.data ?? [])
    hook.setRowCount(data?.rowCount ?? 0)
  }, [JSON.stringify(result?.data)])

  return {
    execute,
    executeAsync,
    isLoading,
    data: result?.data ?? { data: [], rowCount: 0 },
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}
