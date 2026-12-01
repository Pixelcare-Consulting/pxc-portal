import { useAction } from 'next-safe-action/hooks'
import { useEffect } from 'react'

import { DataTableParams } from '@/schema/data-table'
import { SafeActionHook } from '@/types/safe-action'
import { getDataTableOpportunityStageUpdatesSvrClient, getOpportunityStageUpdateByIdClient } from '@/actions/opportunity-stage-update'

export function useOpportunityStageUpdateById(id?: string | null, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getOpportunityStageUpdateByIdClient)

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

export function useDataTableOpportunityStageUpdateSvr(
  opportunityCode: number,
  params: DataTableParams,
  hook: SafeActionHook,
  dependencies?: any[]
) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getDataTableOpportunityStageUpdatesSvrClient)

  useEffect(() => {
    execute({ opportunityCode, ...params })
  }, [
    opportunityCode,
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
