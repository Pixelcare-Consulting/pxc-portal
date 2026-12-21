import { useEffect } from 'react'
import { useAction } from 'next-safe-action/hooks'

import { SalesOrderTableLookups, SalesOrderTableParams } from '@/schema/sales-order'
import { SafeActionHook } from '@/types/safe-action'
import { useServerTable } from '@/hooks/use-server-table'
import { getDataTableSalesOrdersSvrClient, getSalesOrderLookupsClient } from '@/actions/sales-order'

export function useSalesOrderLookups(dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getSalesOrderLookupsClient)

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
export function useDataTableSalesOrdersSvr(
  params: Omit<SalesOrderTableParams, 'lookups'> & { lookups?: SalesOrderTableLookups },
  hook: SafeActionHook,
  dependencies?: any[]
) {
  return useServerTable(getDataTableSalesOrdersSvrClient, params as SalesOrderTableParams, hook, !!params.lookups, dependencies)
}
