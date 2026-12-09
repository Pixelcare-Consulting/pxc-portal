import { useCallback, useEffect, useRef, useState } from 'react'
import { useAction } from 'next-safe-action/hooks'

import { ActivitiesPageInput } from '@/schema/activity'
import { DataTableParams } from '@/schema/data-table'
import { SafeActionHook } from '@/types/safe-action'
import {
  ActivityWithInclude,
  getActivitiesPageClient,
  getActivityByCodeClient,
  getDataTableActivitiesSvrClient
} from '@/actions/activity'

export function useActivitiesPage(input: Omit<ActivitiesPageInput, 'cursor'>) {
  const [items, setItems] = useState<ActivityWithInclude[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)

  const { executeAsync } = useAction(getActivitiesPageClient)

  const inputKey = JSON.stringify(input)

  //* a reply for an older input is dropped
  const requestRef = useRef(0)

  const reload = useCallback(async () => {
    const requestId = ++requestRef.current
    setIsLoading(true)

    const result = await executeAsync({ ...JSON.parse(inputKey), cursor: null })

    if (requestId !== requestRef.current) return

    setItems(result?.data?.items ?? [])
    setNextCursor(result?.data?.nextCursor ?? null)
    setIsLoading(false)
  }, [executeAsync, inputKey])

  const loadMore = useCallback(async () => {
    if (!nextCursor || isLoadingMore) return

    const requestId = requestRef.current
    setIsLoadingMore(true)

    const result = await executeAsync({ ...JSON.parse(inputKey), cursor: nextCursor })

    setIsLoadingMore(false)

    if (requestId !== requestRef.current) return

    setItems((prev) => [...prev, ...(result?.data?.items ?? [])])
    setNextCursor(result?.data?.nextCursor ?? null)
  }, [executeAsync, inputKey, nextCursor, isLoadingMore])

  useEffect(() => {
    reload()
  }, [reload])

  return { items, hasMore: !!nextCursor, isLoading, isLoadingMore, loadMore, reload }
}

export function useDataTableActivitiesSvr(params: DataTableParams, hook: SafeActionHook, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getDataTableActivitiesSvrClient)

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

export function useActivityByCode(code?: number | null, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getActivityByCodeClient)

  useEffect(() => {
    execute({ code })
  }, [code, ...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading,
    data: result.data ?? null,
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}