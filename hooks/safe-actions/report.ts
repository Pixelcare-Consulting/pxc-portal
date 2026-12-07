import { useAction } from 'next-safe-action/hooks'
import { useEffect } from 'react'

import { getDataTableReportsSvrClient, getReportsClient, getViewableReportsClient } from '@/actions/report'
import { ReportModuleKey } from '@/constants/report'
import { DataTableParams } from '@/schema/data-table'
import { SafeActionHook } from '@/types/safe-action'

export function useDataTableReportsSvr(params: DataTableParams, hook: SafeActionHook, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getDataTableReportsSvrClient)

  useEffect(() => {
    execute(params)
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

export function useReports(dependencies?: any[]) {
  const { execute, executeAsync, isExecuting, isIdle, result } = useAction(getReportsClient)

  useEffect(() => {
    execute()
  }, [...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading: isIdle || isExecuting, //* idle counts too, the first render comes before the fetch starts
    data: result.data ?? [],
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}

export function useViewableReports(moduleKey: ReportModuleKey, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting, isIdle, result } = useAction(getViewableReportsClient)

  useEffect(() => {
    execute({ moduleKey })
  }, [moduleKey, ...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading: isIdle || isExecuting,
    data: result.data ?? [],
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}
