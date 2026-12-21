'use client'

import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { format, isValid, parse } from 'date-fns'

import {
  CALENDAR_AGENDA_GROUP_BY,
  CALENDAR_BADGE_VARIANTS,
  CALENDAR_SEARCH_PARAMS,
  CALENDAR_URL_DATE_FORMAT,
  CALENDAR_VIEW_MODES
} from '@/constants/full-calendar'
import { getCalendarWindow } from '@/lib/full-calendar'
import { CalendarEventParams } from '@/schema/full-calendar-params'
import { FullCalendarAgendaGroupBy, FullCalendarBadgeVariant, FullCalendarViewMode } from '@/types/full-calendar'

export type CalendarColumnFilter = { id: string; value: unknown }

export type UseFullCalendarControllerOptions = {
  views?: FullCalendarViewMode[]
  defaultView?: FullCalendarViewMode
  badgeVariant?: FullCalendarBadgeVariant
  use24HourFormat?: boolean
  agendaModeGroupBy?: FullCalendarAgendaGroupBy
  //* namespaces the search params, two calendars on one page would fight over the bare keys
  paramKey?: string
  //* false keeps every setting in react only, nothing is written to the url
  persist?: boolean
}

//* reads one search param, falls back to the prop when it is missing or not a value we allow
function readParam<T extends string>(raw: string | null | undefined, allowed: readonly T[], fallback: T): T {
  return allowed.includes(raw as T) ? (raw as T) : fallback
}

//* a whole number or nothing, a hand typed code that isn't one is ignored
function toCode(raw: string | null) {
  return raw && /^\d+$/.test(raw) ? Number(raw) : null
}

export function useFullCalendarController(options: UseFullCalendarControllerOptions = {}) {
  const {
    views = [...CALENDAR_VIEW_MODES],
    defaultView = 'month',
    badgeVariant: badgeVariantProp = 'colored',
    use24HourFormat: use24HourFormatProp = false,
    agendaModeGroupBy: agendaModeGroupByProp = 'date',
    paramKey,
    persist = true
  } = options

  const searchParams = useSearchParams()

  const keyOf = useCallback((key: string) => (paramKey ? `${paramKey}.${key}` : key), [paramKey])

  //* local store stands in for the url when persist is off
  const [localParams, setLocalParams] = useState<Record<string, string>>({})

  const readSetting = useCallback(
    (key: string) => (persist ? searchParams.get(keyOf(key)) : (localParams[key] ?? null)),
    [persist, searchParams, keyOf, localParams]
  )

  //! one replace for every key, two replaces from the same searchParams would drop one
  const writeSettings = useCallback(
    (entries: Record<string, string | null>) => {
      if (!persist) {
        setLocalParams((prev) => {
          const next = { ...prev }

          for (const [key, value] of Object.entries(entries)) {
            if (value === null) delete next[key]
            else next[key] = value
          }

          return next
        })

        return
      }

      const params = new URLSearchParams(searchParams.toString())

      for (const [key, value] of Object.entries(entries)) {
        if (value === null) params.delete(keyOf(key))
        else params.set(keyOf(key), value)
      }

      //* no navigation, so no server round trip, next keeps useSearchParams in sync
      //! globalThis, the local `window` below is the calendar range
      globalThis.history.replaceState(null, '', `?${params.toString()}`)
    },
    [persist, searchParams, keyOf]
  )

  const writeSetting = useCallback((key: string, value: string) => writeSettings({ [key]: value }), [writeSettings])

  //! only views the caller allows, a hand typed ?view= outside the list falls back
  const view = readParam(readSetting(CALENDAR_SEARCH_PARAMS.VIEW), views, views.includes(defaultView) ? defaultView : views[0])
  const badgeVariant = readParam(readSetting(CALENDAR_SEARCH_PARAMS.BADGE), CALENDAR_BADGE_VARIANTS, badgeVariantProp)
  const agendaModeGroupBy = readParam(readSetting(CALENDAR_SEARCH_PARAMS.GROUP_BY), CALENDAR_AGENDA_GROUP_BY, agendaModeGroupByProp)

  const rawTimeFormat = readSetting(CALENDAR_SEARCH_PARAMS.TIME_FORMAT)
  const use24HourFormat = rawTimeFormat === null ? use24HourFormatProp : rawTimeFormat === '1'

  //! a missing or bad date falls back to today
  const rawDate = readSetting(CALENDAR_SEARCH_PARAMS.DATE)

  const selectedDate = useMemo(() => {
    const parsed = rawDate ? parse(rawDate, CALENDAR_URL_DATE_FORMAT, new Date()) : null
    return parsed && isValid(parsed) ? parsed : new Date()
  }, [rawDate])

  const detailsEventCode = toCode(readSetting(CALENDAR_SEARCH_PARAMS.EVENT))

  //* `update` drives the form, absent is closed, `add` is a new event, a code is the event being edited
  const rawUpdate = readSetting(CALENDAR_SEARCH_PARAMS.UPDATE)
  const formEventCode = toCode(rawUpdate)
  const isFormOpen = rawUpdate === 'add' || formEventCode !== null

  const [globalFilter, setGlobalFilter] = useState('')
  const [columnFilters, setColumnFilters] = useState<CalendarColumnFilter[]>([])

  //* soft deleted events are hidden until this is flipped, the where builder drops the deletedAt null check
  const [isShowDeleted, setIsShowDeleted] = useState(false)

  //* cancelled events show until this is flipped off
  const [isShowCancelled, setIsShowCancelled] = useState(true)

  //* a refetch still fires when the params are unchanged, e.g. right after a mutation
  const [refreshKey, setRefreshKey] = useState(0)

  const setView = useCallback((next: FullCalendarViewMode) => writeSetting(CALENDAR_SEARCH_PARAMS.VIEW, next), [writeSetting])
  const setBadgeVariant = useCallback((next: FullCalendarBadgeVariant) => writeSetting(CALENDAR_SEARCH_PARAMS.BADGE, next), [writeSetting])
  const setAgendaModeGroupBy = useCallback((next: FullCalendarAgendaGroupBy) => writeSetting(CALENDAR_SEARCH_PARAMS.GROUP_BY, next), [writeSetting]) // prettier-ignore

  const toggleTimeFormat = useCallback(
    () => writeSetting(CALENDAR_SEARCH_PARAMS.TIME_FORMAT, use24HourFormat ? '0' : '1'),
    [writeSetting, use24HourFormat]
  )

  const handleSelectDate = useCallback(
    (date: Date | undefined) => {
      if (!date) return
      writeSetting(CALENDAR_SEARCH_PARAMS.DATE, format(date, CALENDAR_URL_DATE_FORMAT))
    },
    [writeSetting]
  )

  //* details and form never stack, opening one closes the other
  const openEventDetails = useCallback(
    (code: number) => writeSettings({ [CALENDAR_SEARCH_PARAMS.EVENT]: String(code), [CALENDAR_SEARCH_PARAMS.UPDATE]: null }),
    [writeSettings]
  )

  const closeEventDetails = useCallback(() => writeSettings({ [CALENDAR_SEARCH_PARAMS.EVENT]: null }), [writeSettings])

  const openForm = useCallback(
    (target: 'add' | number) => writeSettings({ [CALENDAR_SEARCH_PARAMS.UPDATE]: String(target), [CALENDAR_SEARCH_PARAMS.EVENT]: null }),
    [writeSettings]
  )

  const closeForm = useCallback(() => writeSettings({ [CALENDAR_SEARCH_PARAMS.UPDATE]: null }), [writeSettings])

  //* an empty value drops the filter instead of sending an empty array to prisma
  const setColumnFilter = useCallback((id: string, value: unknown) => {
    setColumnFilters((prev) => {
      const rest = prev.filter((filter) => filter.id !== id)
      const isEmpty = value === undefined || value === null || (Array.isArray(value) && value.length === 0)
      return isEmpty ? rest : [...rest, { id, value }]
    })
  }, [])

  const clearFilters = useCallback(() => {
    setGlobalFilter('')
    setColumnFilters([])
  }, [])

  const toggleShowDeleted = useCallback((next?: boolean) => setIsShowDeleted((prev) => next ?? !prev), [])
  const toggleShowCancelled = useCallback((next?: boolean) => setIsShowCancelled((prev) => next ?? !prev), [])

  const refetch = useCallback(() => setRefreshKey((key) => key + 1), [])

  const hasFilters = globalFilter.trim().length > 0 || columnFilters.length > 0

  const window = useMemo(() => getCalendarWindow(view, selectedDate), [view, selectedDate])

  const params: CalendarEventParams = useMemo(
    () => ({ start: window.start, end: window.end, globalFilter, columnFilters, isShowDeleted, isShowCancelled }),
    [window.start, window.end, globalFilter, columnFilters, isShowDeleted, isShowCancelled]
  )

  return {
    view,
    views,
    setView,
    selectedDate,
    setSelectedDate: handleSelectDate,
    detailsEventCode,
    openEventDetails,
    closeEventDetails,
    isFormOpen,
    formEventCode,
    openForm,
    closeForm,
    badgeVariant,
    setBadgeVariant,
    use24HourFormat,
    toggleTimeFormat,
    agendaModeGroupBy,
    setAgendaModeGroupBy,
    globalFilter,
    setGlobalFilter,
    columnFilters,
    setColumnFilter,
    clearFilters,
    hasFilters,
    isShowDeleted,
    toggleShowDeleted,
    isShowCancelled,
    toggleShowCancelled,
    params,
    refreshKey,
    refetch
  }
}

export type FullCalendarController = ReturnType<typeof useFullCalendarController>
