import { CALENDAR_DATE_FORMAT, MIN_LAYOUT_DURATION_MINUTES, WEEK_STARTS_ON } from '@/constants/full-calendar'
import { FullCalendarCell, FullCalendarViewMode, FullCalendarEvent } from '@/types/full-calendar'
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInDays,
  differenceInMinutes,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isSameDay,
  isSameMonth,
  isSameWeek,
  isSameYear,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
  subWeeks,
  subYears
} from 'date-fns'

export function rangeText(view: FullCalendarViewMode, date: Date): string {
  let start: Date
  let end: Date

  switch (view) {
    case 'month':
      start = startOfMonth(date)
      end = endOfMonth(date)
      break
    case 'week':
      start = startOfWeek(date, { weekStartsOn: WEEK_STARTS_ON })
      end = endOfWeek(date, { weekStartsOn: WEEK_STARTS_ON })
      break
    case 'day':
      return format(date, CALENDAR_DATE_FORMAT)
    case 'year':
      start = startOfYear(date)
      end = endOfYear(date)
      break
    case 'agenda':
      start = startOfMonth(date)
      end = endOfMonth(date)
      break
    default:
      return 'Error while formatting'
  }

  return `${format(start, CALENDAR_DATE_FORMAT)} - ${format(end, CALENDAR_DATE_FORMAT)}`
}

export function navigateDate(date: Date, view: FullCalendarViewMode, direction: 'previous' | 'next'): Date {
  const operations: Record<FullCalendarViewMode, (d: Date, n: number) => Date> = {
    month: direction === 'next' ? addMonths : subMonths,
    week: direction === 'next' ? addWeeks : subWeeks,
    day: direction === 'next' ? addDays : subDays,
    year: direction === 'next' ? addYears : subYears,
    agenda: direction === 'next' ? addMonths : subMonths
  }

  return operations[view](date, 1)
}

export function getEventsCount(events: FullCalendarEvent[], date: Date, view: FullCalendarViewMode): number {
  const compareFns: Record<FullCalendarViewMode, (d1: Date, d2: Date) => boolean> = {
    day: isSameDay,
    week: (d1, d2) => isSameWeek(d1, d2, { weekStartsOn: WEEK_STARTS_ON }),
    month: isSameMonth,
    year: isSameYear,
    agenda: isSameMonth
  }

  const compareFn = compareFns[view]
  return events.filter((event) => compareFn(parseISO(event.startDate), date)).length
}

//* where one event sits in its own cluster, the cluster decides the width, not the whole day
export type FullCalendarEventLayout = {
  event: FullCalendarEvent
  //* which lane inside the cluster
  column: number
  //* how many lanes that cluster needs
  columnCount: number
}

//* the events a cluster has no room for, shown as one +n chip in its last lane
export type FullCalendarOverflowLayout = {
  //* the whole cluster, the list dialog shows every event in it
  events: FullCalendarEvent[]
  hiddenCount: number
  //* the earliest hidden event, the chip sits at its start
  startDate: string
  column: number
  columnCount: number
}

export type FullCalendarDayLayout = {
  layouts: FullCalendarEventLayout[]
  overflows: FullCalendarOverflowLayout[]
}

//! a zero length task would never overlap the one beside it and the two would stack
function getLayoutEnd(event: FullCalendarEvent, start: number) {
  return Math.max(parseISO(event.endDate).getTime(), start + MIN_LAYOUT_DURATION_MINUTES * 60_000)
}

//! a run of events chained by overlap, two clusters never touch so each is sized on its own
function toOverlapClusters(dayEvents: FullCalendarEvent[]): FullCalendarEvent[][] {
  //! toSorted, sort would reorder the caller's array and that array comes from context
  const sorted = dayEvents.toSorted((a, b) => parseISO(a.startDate).getTime() - parseISO(b.startDate).getTime())

  const clusters: FullCalendarEvent[][] = []

  let current: FullCalendarEvent[] = []
  let clusterEnd = 0

  for (const event of sorted) {
    const start = parseISO(event.startDate).getTime()
    const end = getLayoutEnd(event, start)

    //* starts after everything so far ended, so nothing here can reach it
    if (current.length > 0 && start >= clusterEnd) {
      clusters.push(current)
      current = []
      clusterEnd = 0
    }

    current.push(event)
    clusterEnd = Math.max(clusterEnd, end)
  }

  if (current.length > 0) clusters.push(current)

  return clusters
}

//* packs one cluster into lanes, an event reuses a lane once the last one in it has ended
function toColumns(cluster: FullCalendarEvent[]) {
  const laneEnds: number[] = []
  const placed: { event: FullCalendarEvent; column: number }[] = []

  for (const event of cluster) {
    const start = parseISO(event.startDate).getTime()
    const end = getLayoutEnd(event, start)

    let column = laneEnds.findIndex((laneEnd) => start >= laneEnd)
    if (column === -1) column = laneEnds.length

    laneEnds[column] = end
    placed.push({ event, column })
  }

  return { placed, laneCount: laneEnds.length }
}

//! past maxLanes the last lane turns into a +n chip, thinner columns would leave every title unreadable
function fitToLanes(cluster: FullCalendarEvent[], maxLanes: number): FullCalendarDayLayout {
  const { placed, laneCount } = toColumns(cluster)

  if (laneCount <= maxLanes) {
    return { layouts: placed.map((item) => ({ ...item, columnCount: laneCount })), overflows: [] }
  }

  const chipColumn = maxLanes - 1
  const shown = placed.filter((item) => item.column < chipColumn)
  //* placed keeps the cluster's start order, so the first hidden one is the earliest
  const hidden = placed.filter((item) => item.column >= chipColumn)

  return {
    layouts: shown.map((item) => ({ ...item, columnCount: maxLanes })),
    overflows: [
      { events: cluster, hiddenCount: hidden.length, startDate: hidden[0].event.startDate, column: chipColumn, columnCount: maxLanes }
    ]
  }
}

//* every event of one day with its lane, week and day views position from this
export function getDayEventLayouts(dayEvents: FullCalendarEvent[], maxLanes: number): FullCalendarDayLayout {
  const day: FullCalendarDayLayout = { layouts: [], overflows: [] }

  for (const cluster of toOverlapClusters(dayEvents)) {
    const { layouts, overflows } = fitToLanes(cluster, maxLanes)
    day.layouts.push(...layouts)
    day.overflows.push(...overflows)
  }

  return day
}

//* each lane gets an equal share of the day column
export function getLaneStyle(startDate: string, day: Date, column: number, columnCount: number) {
  const start = parseISO(startDate)
  const dayStart = startOfDay(day)
  const clampedStart = start < dayStart ? dayStart : start
  const startMinutes = differenceInMinutes(clampedStart, dayStart)

  //* 1440 minutes in a day
  const top = (startMinutes / 1440) * 100
  const width = 100 / columnCount

  return { top: `${top}%`, width: `${width}%`, left: `${column * width}%` }
}

export function getCalendarCells(selectedDate: Date): FullCalendarCell[] {
  const year = selectedDate.getFullYear()
  const month = selectedDate.getMonth()

  const daysInMonth = endOfMonth(selectedDate).getDate()
  const daysInPrevMonth = endOfMonth(new Date(year, month - 1)).getDate()

  //* how many trailing days of the previous month fill the first row
  const leadingDays = (startOfMonth(selectedDate).getDay() - WEEK_STARTS_ON + 7) % 7
  const totalDays = leadingDays + daysInMonth

  const prevMonthCells = Array.from({ length: leadingDays }, (_, i) => ({
    day: daysInPrevMonth - leadingDays + i + 1,
    isCurrentMonth: false,
    date: new Date(year, month - 1, daysInPrevMonth - leadingDays + i + 1)
  }))

  const currentMonthCells = Array.from({ length: daysInMonth }, (_, i) => ({
    day: i + 1,
    isCurrentMonth: true,
    date: new Date(year, month, i + 1)
  }))

  const nextMonthCells = Array.from({ length: (7 - (totalDays % 7)) % 7 }, (_, i) => ({
    day: i + 1,
    isCurrentMonth: false,
    date: new Date(year, month + 1, i + 1)
  }))

  return [...prevMonthCells, ...currentMonthCells, ...nextMonthCells]
}

//! deliberately coarse, day, week, month and agenda share one window so switching between them never refetches
//* every view filters the array itself, so loading a whole month for the day view costs nothing but a few rows
export function getCalendarWindow(view: FullCalendarViewMode, date: Date): { start: Date; end: Date } {
  if (view === 'year') return { start: startOfYear(date), end: endOfYear(date) }

  //* the month grid draws leading and trailing days, and it covers any week holding this date
  const cells = getCalendarCells(date)
  return { start: startOfDay(cells[0].date), end: endOfDay(cells[cells.length - 1].date) }
}

//* an event belongs to a window when the ranges overlap, not when it starts inside
export function isEventInRange(event: FullCalendarEvent, start: Date, end: Date): boolean {
  return parseISO(event.startDate) <= end && parseISO(event.endDate) >= start
}

//! the all day banner holds two kinds, an all day event and a timed one that runs past midnight
//* neither fits the hour grid, so both sit in the banner and both collapse when dropped on a time slot
export function isBannerEvent(event: FullCalendarEvent): boolean {
  return !!event.isAllDay || !isSameDay(parseISO(event.startDate), parseISO(event.endDate))
}

//* compared by day, so an edge resize highlight covers every cell the range touches, week rows included
export function isDayInRange(day: Date, start: Date, end: Date): boolean {
  const target = startOfDay(day).getTime()
  return target >= startOfDay(start).getTime() && target <= startOfDay(end).getTime()
}

export function calculateMonthEventPositions(
  multiDayEvents: FullCalendarEvent[],
  singleDayEvents: FullCalendarEvent[],
  selectedDate: Date
): Record<string, number> {
  const monthStart = startOfMonth(selectedDate)
  const monthEnd = endOfMonth(selectedDate)

  const eventPositions: Record<string, number> = {}
  const occupiedPositions: Record<string, boolean[]> = {}

  eachDayOfInterval({ start: monthStart, end: monthEnd }).forEach((day) => {
    occupiedPositions[day.toISOString()] = [false, false, false]
  })

  //! toSorted, sort would reorder the caller's arrays and those come from context
  const sortedEvents = [
    ...multiDayEvents.toSorted((a, b) => {
      const aDuration = differenceInDays(parseISO(a.endDate), parseISO(a.startDate))
      const bDuration = differenceInDays(parseISO(b.endDate), parseISO(b.startDate))
      return bDuration - aDuration || parseISO(a.startDate).getTime() - parseISO(b.startDate).getTime()
    }),
    ...singleDayEvents.toSorted((a, b) => parseISO(a.startDate).getTime() - parseISO(b.startDate).getTime())
  ]

  sortedEvents.forEach((event) => {
    const eventStart = parseISO(event.startDate)
    const eventEnd = parseISO(event.endDate)
    const eventDays = eachDayOfInterval({
      start: eventStart < monthStart ? monthStart : eventStart,
      end: eventEnd > monthEnd ? monthEnd : eventEnd
    })

    let position = -1

    for (let i = 0; i < 3; i++) {
      if (
        eventDays.every((day) => {
          const dayPositions = occupiedPositions[startOfDay(day).toISOString()]
          return dayPositions && !dayPositions[i]
        })
      ) {
        position = i
        break
      }
    }

    if (position !== -1) {
      eventDays.forEach((day) => {
        const dayKey = startOfDay(day).toISOString()
        occupiedPositions[dayKey][position] = true
      })
      eventPositions[event.id] = position
    }
  })

  return eventPositions
}

export function getMonthCellEvents(date: Date, events: FullCalendarEvent[], eventPositions: Record<string, number>) {
  const dayStart = startOfDay(date)
  const eventsForDate = events.filter((event) => {
    const eventStart = parseISO(event.startDate)
    const eventEnd = parseISO(event.endDate)
    return (dayStart >= eventStart && dayStart <= eventEnd) || isSameDay(dayStart, eventStart) || isSameDay(dayStart, eventEnd)
  })

  return eventsForDate
    .map((event) => ({
      ...event,
      position: eventPositions[event.id] ?? -1,
      isMultiDay: event.startDate !== event.endDate
    }))
    .sort((a, b) => {
      if (a.isMultiDay && !b.isMultiDay) return -1
      if (!a.isMultiDay && b.isMultiDay) return 1
      return a.position - b.position
    })
}

export function formatTime(date: Date | string, use24HourFormat: boolean): string {
  const parsedDate = typeof date === 'string' ? parseISO(date) : date
  if (!isValid(parsedDate)) return ''
  return format(parsedDate, use24HourFormat ? 'HH:mm' : 'h:mm a')
}

export const getFirstLetters = (str: string): string => {
  if (!str) return ''
  const words = str.split(' ')
  if (words.length === 1) return words[0].charAt(0).toUpperCase()
  return `${words[0].charAt(0).toUpperCase()}${words[1].charAt(0).toUpperCase()}`
}

export const getEventsForMonth = (events: FullCalendarEvent[], date: Date): FullCalendarEvent[] => {
  const startOfMonthDate = startOfMonth(date)
  const endOfMonthDate = endOfMonth(date)

  return events.filter((event) => {
    const eventStart = parseISO(event.startDate)
    const eventEnd = parseISO(event.endDate)
    return isValid(eventStart) && isValid(eventEnd) && eventStart <= endOfMonthDate && eventEnd >= startOfMonthDate
  })
}
