import { useEffect } from 'react'
import { useAction } from 'next-safe-action/hooks'
import { format } from 'date-fns'

import { DataTableParams } from '@/schema/data-table'
import { SalesQuotationTableLookups, SalesQuotationTableParams } from '@/schema/sales-quotation'
import { SafeActionHook } from '@/types/safe-action'
import { useServerTable } from '@/hooks/use-server-table'
import {
  getDataTableGLAccountsSvrClient,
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

//* shows loading until the page's lookups arrive, every request then reuses them
export function useDataTableSalesQuotationsSvr(
  params: Omit<SalesQuotationTableParams, 'lookups'> & { lookups?: SalesQuotationTableLookups },
  hook: SafeActionHook,
  dependencies?: any[]
) {
  return useServerTable(getDataTableSalesQuotationsSvrClient, params as SalesQuotationTableParams, hook, !!params.lookups, dependencies)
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
