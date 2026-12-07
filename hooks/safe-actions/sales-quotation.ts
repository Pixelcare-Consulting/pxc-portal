import { useEffect } from 'react'
import { useAction } from 'next-safe-action/hooks'
import { format } from 'date-fns'

import { DataTableParams } from '@/schema/data-table'
import { SalesQuotationTableLookups, SalesQuotationTableParams } from '@/schema/sales-quotation'
import { SafeActionHook } from '@/types/safe-action'
import {
  getDataTableQuotationBpsSvrClient,
  getDataTableGLAccountsSvrClient,
  getDataTableSalesItemsSvrClient,
  getDataTableSalesQuotationsSvrClient,
  getCurrencyRatesClient,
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

const NO_RATES = { date: '', rates: {} as Record<string, number>, missing: [] as string[] }

//* sap's rates for the codes on the date, asked again only when either changes
export function useCurrencyRates(currencies: string[], date: Date | null) {
  const { execute, isExecuting: isLoading, result } = useAction(getCurrencyRatesClient)

  const codes = [...new Set(currencies.filter(Boolean))].toSorted()
  const codesKey = codes.join(',')
  const day = date ? format(date, 'yyyy-MM-dd') : ''

  useEffect(() => {
    if (codes.length < 1 || !day) return
    execute({ currencies: codes, date: day })
  }, [codesKey, day])

  //! a stale answer for other codes or another day must not be read as this one
  const isCurrent =
    !!result.data && result.data.date === day && codes.every((code) => code in result.data!.rates || result.data!.missing.includes(code))

  if (codes.length < 1 || !day) return { ...NO_RATES, isLoading: false }

  return { ...(isCurrent ? result.data! : NO_RATES), isLoading: isLoading || !isCurrent }
}
