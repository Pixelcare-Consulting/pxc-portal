import { useEffect } from 'react'
import { useAction } from 'next-safe-action/hooks'

import { EmployeeTableLookups, EmployeeTableParams } from '@/schema/user-employee-profile'
import { SafeActionHook } from '@/types/safe-action'
import {
  getDataTableEmployeesSvrClient,
  getEmployeeLookupsClient,
  getEmployeeProfileCompaniesClient
} from '@/actions/user-employee-profile'

export function useEmployeeProfileCompanies(dependencies?: any[]) {
  const { execute, executeAsync, isExecuting, result } = useAction(getEmployeeProfileCompaniesClient)

  useEffect(() => {
    execute()
  }, [...(dependencies || [])])

  return {
    execute,
    executeAsync,
    //* loading until the first answer, so the form never builds rows from an empty list
    isLoading: isExecuting || (!result.data && !result.serverError),
    data: result.data ?? [],
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}

//* nothing runs until a database is picked
export function useEmployeeLookups(dbCode: string | null, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result, reset } = useAction(getEmployeeLookupsClient)

  useEffect(() => {
    reset()
    if (dbCode) execute({ dbCode })
  }, [dbCode, ...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading,
    data: result.data,
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}

//* shows loading until the lookups arrive, every request then reuses them
export function useDataTableEmployeesSvr(
  params: Omit<EmployeeTableParams, 'lookups' | 'dbCode'> & { dbCode: string | null; lookups?: EmployeeTableLookups },
  hook: SafeActionHook,
  dependencies?: any[]
) {
  const { execute, executeAsync, isExecuting, result } = useAction(getDataTableEmployeesSvrClient)

  const isReady = !!params.lookups && !!params.dbCode
  const isLoading = isExecuting || !isReady

  const filtersKey = JSON.stringify([params.globalFilter, params.columnFilters])

  //* back to page 1 when a filter changes, a narrower result may not reach the current page
  useEffect(() => {
    hook.setPageIndex?.(0)
  }, [filtersKey])

  useEffect(() => {
    if (!params.lookups || !params.dbCode) return
    execute({ ...params, dbCode: params.dbCode, lookups: params.lookups })
  }, [
    isReady,
    params.dbCode,
    params.page,
    params.perPage,
    params?.globalFilter,
    JSON.stringify(params?.sorting),
    JSON.stringify(params?.columnFilters),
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
    data: result?.data ?? { data: [], rowCount: 0, error: null },
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}
