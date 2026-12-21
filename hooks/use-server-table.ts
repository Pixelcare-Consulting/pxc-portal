import { useEffect } from 'react'
import { useAction } from 'next-safe-action/hooks'

import { DataTableParams } from '@/schema/data-table'
import { SafeActionHook } from '@/types/safe-action'

type TableResult = { data: any[]; rowCount: number; error: string | null }

//* one server table runner, waits until isReady then reruns on paging, sorting and filters
//* e.g. useServerTable(getDataTableSalesItemsSvrClient, params, hook, isOpen) for the item picker
export function useServerTable(actionFn: any, params: DataTableParams, hook: SafeActionHook, isReady: boolean, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting, result } = useAction(actionFn)

  const filtersKey = JSON.stringify([params.globalFilter, params.columnFilters])

  //* back to page 1 when a filter changes, a narrower result may not reach the current page
  useEffect(() => {
    hook.setPageIndex?.(0)
  }, [filtersKey])

  useEffect(() => {
    if (!isReady) return
    execute(params as any)
  }, [isReady, params.page, params.perPage, filtersKey, JSON.stringify(params.sorting), ...(dependencies || [])])

  const data = result.data as TableResult | undefined

  //* set data and row count when data is available
  useEffect(() => {
    hook.setData(data?.data ?? [])
    hook.setRowCount(data?.rowCount ?? 0)
  }, [JSON.stringify(data)])

  return {
    execute,
    executeAsync,
    isLoading: isExecuting || !isReady,
    data: data ?? { data: [], rowCount: 0, error: null },
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}
