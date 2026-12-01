import { useAction } from 'next-safe-action/hooks'
import { useEffect } from 'react'

import { DataTableParams } from '@/schema/data-table'
import { SafeActionHook } from '@/types/safe-action'
import { getDataTableLeadStageUpdatesSvrClient, getLeadStageUpdateByIdClient } from '@/actions/lead-stage-update'

export function useLeadStageUpdateById(id?: string | null, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getLeadStageUpdateByIdClient)

  useEffect(() => {
    execute({ id })
  }, [id, ...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading,
    data: result.data ?? null,
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}

export function useDataTableLeadStageUpdateSvr(leadCode: number, params: DataTableParams, hook: SafeActionHook, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getDataTableLeadStageUpdatesSvrClient)

  useEffect(() => {
    execute({ leadCode, ...params })
  }, [
    leadCode,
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
