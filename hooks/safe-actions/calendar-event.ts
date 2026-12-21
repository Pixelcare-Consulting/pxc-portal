import { useAction } from 'next-safe-action/hooks'
import { useEffect, useState } from 'react'

import { getCalendarEventByCodeClient, getCalendarEventsSvrClient, type CalendarEventWithInclude } from '@/actions/calendar-event'
import { CalendarEventParams } from '@/schema/full-calendar-params'

export function useCalendarEventsSvr(params: CalendarEventParams, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getCalendarEventsSvrClient)

  //! holds the last result, without it `data` empties mid refetch and the calendar flashes its skeleton
  const [data, setData] = useState<CalendarEventWithInclude[]>([])

  //! an empty month is a real answer, so `data.length` cannot tell a first load from an empty one
  const [hasLoaded, setHasLoaded] = useState(false)

  useEffect(() => {
    execute(params)
    //! dates compare by value, the params object is rebuilt every render so a reference check never settles
  }, [
    params.start.getTime(),
    params.end.getTime(),
    params.globalFilter,
    JSON.stringify(params.columnFilters),
    params.isShowDeleted,
    params.isShowCancelled,
    ...(dependencies || [])
  ])

  //* only a delivered result replaces what is on screen
  useEffect(() => {
    if (!result?.data) return
    setData(result.data)
    setHasLoaded(true)
  }, [JSON.stringify(result?.data)])

  return {
    execute,
    executeAsync,
    isLoading,
    hasLoaded,
    data,
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}

export function useCalendarEventByCode(code?: number | null, dependencies?: any[]) {
  const { execute, executeAsync, isExecuting: isLoading, result } = useAction(getCalendarEventByCodeClient)

  useEffect(() => {
    //* no code means nothing to fetch, skip the round trip
    if (!code) return
    execute({ code })
  }, [code, ...(dependencies || [])])

  return {
    execute,
    executeAsync,
    isLoading,
    data: result?.data ?? null,
    error: { serverError: result.serverError, validationError: result.validationErrors }
  }
}
