import { useEffect } from 'react'
import { useAction } from 'next-safe-action/hooks'

import { DataTableParams } from '@/schema/data-table'
import { SafeActionHook } from '@/types/safe-action'
import {
  getDataTableBusinessPartnerPickerSvrClient,
  getDataTableOpportunitiesSvrClient,
  getKanbanOpportunitiesSvrClient,
  getKanbanOpportunityColumnSvrClient
} from '@/actions/opportunity'
import { useServerTable } from '@/hooks/safe-actions/sales-quotation'
import { useKanbanBoard } from '@/hooks/use-kanban-board'
import { KanbanBoardParams } from '@/schema/kanban'

export function useKanbanOpportunities(params: KanbanBoardParams, isEnabled: boolean, refreshKey?: number) {
  const board = useAction(getKanbanOpportunitiesSvrClient)
  const column = useAction(getKanbanOpportunityColumnSvrClient)

  return useKanbanBoard({
    fetchBoard: async (input) => (await board.executeAsync(input))?.data,
    fetchColumn: async (input) => (await column.executeAsync(input))?.data,
    params,
    isEnabled,
    refreshKey
  })
}

export function useDataTableOpportunitiesSvr(params: DataTableParams, hook: SafeActionHook, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getDataTableOpportunitiesSvrClient)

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

export function useDataTableOpportunityPickerSvr(params: DataTableParams, hook: SafeActionHook, isEnabled: boolean) {
  return useServerTable(getDataTableOpportunitiesSvrClient, params, hook, isEnabled)
}

export function useDataTableBusinessPartnerPickerSvr(params: DataTableParams, hook: SafeActionHook, isEnabled: boolean) {
  return useServerTable(getDataTableBusinessPartnerPickerSvrClient, params, hook, isEnabled)
}
