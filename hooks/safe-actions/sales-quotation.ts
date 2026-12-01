import { useEffect } from 'react'
import { useAction } from 'next-safe-action/hooks'

import { DataTableParams } from '@/schema/data-table'
import { SalesQuotationTableLookups, SalesQuotationTableParams } from '@/schema/sales-quotation'
import { SafeActionHook } from '@/types/safe-action'
import {
  getDataTableQuotationBpsSvrClient,
  getDataTableGLAccountsSvrClient,
  getDataTableSalesItemsSvrClient,
  getDataTableSalesQuotationsSvrClient,
  getSalesQuotationLookupsClient
} from '@/actions/sales-quotation'

export function useSalesQuotationLookups(dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getSalesQuotationLookupsClient)

  useEffect(() => {
    execute()
  }, [...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading,
    isLoaded: !!result.data,
    data: result.data ?? { currencies: [], salesPersons: [], vatGroups: [], localCurrency: null, systemCurrency: null, series: [] },
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}

type TableResult = { data: any[]; rowCount: number; error: string | null }

//* one server table runner, waits until isReady then reruns on paging, sorting and filters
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

//* shows loading until the page's lookups arrive, every request then reuses them
export function useDataTableSalesQuotationsSvr(
  params: Omit<SalesQuotationTableParams, 'lookups'> & { lookups?: SalesQuotationTableLookups },
  hook: SafeActionHook,
  dependencies?: any[]
) {
  return useServerTable(getDataTableSalesQuotationsSvrClient, params as SalesQuotationTableParams, hook, !!params.lookups, dependencies)
}

export function useDataTableQuotationBpsSvr(params: DataTableParams, hook: SafeActionHook, isEnabled: boolean) {
  return useServerTable(getDataTableQuotationBpsSvrClient, params, hook, isEnabled)
}

export function useDataTableSalesItemsSvr(params: DataTableParams, hook: SafeActionHook, isEnabled: boolean) {
  return useServerTable(getDataTableSalesItemsSvrClient, params, hook, isEnabled)
}

export function useDataTableGLAccountsSvr(params: DataTableParams, hook: SafeActionHook, isEnabled: boolean) {
  return useServerTable(getDataTableGLAccountsSvrClient, params, hook, isEnabled)
}
