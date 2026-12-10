import { addDays, differenceInDays, endOfWeek, isAfter, isBefore, parseISO, startOfDay, startOfWeek } from 'date-fns'
import { useMemo } from 'react'

import { FullCalendarMonthEventBadge } from '../month-view/full-calendar-month-event-badge'
import { FullCalendarEvent } from '@/types/full-calendar'
import { CALENDAR_DATE_ATTRIBUTE, WEEK_STARTS_ON } from '@/constants/full-calendar'
import { useFullCalendarDnD } from '@/hooks/full-calendar/use-full-calendar-dnd'
import { isDayInRange } from '@/lib/full-calendar'
import { cn } from '@/lib/utils'

type FullCalendarWeekViewMultiDayEventsRowProps = {
  selectedDate: Date
  multiDayEvents: FullCalendarEvent[]
}

export function FullCalendarWeekViewMultiDayEventsRow({ selectedDate, multiDayEvents }: FullCalendarWeekViewMultiDayEventsRowProps) {
  const { edgeResize } = useFullCalendarDnD()

  const weekStart = startOfWeek(selectedDate, { weekStartsOn: WEEK_STARTS_ON })
  const weekEnd = endOfWeek(selectedDate, { weekStartsOn: WEEK_STARTS_ON })
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const processedEvents = useMemo(() => {
    return multiDayEvents
      .map((event) => {
        const start = parseISO(event.startDate)
        const end = parseISO(event.endDate)
        const adjustedStart = isBefore(start, weekStart) ? weekStart : start
        const adjustedEnd = isAfter(end, weekEnd) ? weekEnd : end
        const startIndex = differenceInDays(adjustedStart, weekStart)
        const endIndex = differenceInDays(adjustedEnd, weekStart)

        return {
          ...event,
          adjustedStart,
          adjustedEnd,
          startIndex,
          endIndex
        }
      })
      .sort((a, b) => {
        const startDiff = a.adjustedStart.getTime() - b.adjustedStart.getTime()
        if (startDiff !== 0) return startDiff
        return b.endIndex - b.startIndex - (a.endIndex - a.startIndex)
      })
  }, [multiDayEvents, weekStart, weekEnd])

  const eventRows = useMemo(() => {
    const rows: (typeof processedEvents)[] = []

    processedEvents.forEach((event) => {
      let rowIndex = rows.findIndex((row) => row.every((e) => e.endIndex < event.startIndex || e.startIndex > event.endIndex))

      if (rowIndex === -1) {
        rowIndex = rows.length
        rows.push([])
      }

      rows[rowIndex].push(event)
    })

    return rows
  }, [processedEvents])

  const hasEventsInWeek = useMemo(() => {
    return multiDayEvents.some((event) => {
      const start = parseISO(event.startDate)
      const end = parseISO(event.endDate)

      return (
        //* starts inside the week
        (start >= weekStart && start <= weekEnd) ||
        //* ends inside the week
        (end >= weekStart && end <= weekEnd) ||
        //* covers the whole week
        (start <= weekStart && end >= weekEnd)
      )
    })
  }, [multiDayEvents, weekStart, weekEnd])

  if (!hasEventsInWeek) {
    return null
  }

  return (
    <div className='flex overflow-hidden'>
      <div className='w-18 border-b'></div>
      <div className='grid flex-1 grid-cols-7 divide-x border-b border-l'>
        {weekDays.map((day, dayIndex) => (
          <div
            key={day.toISOString()}
            //* an edge resize hit tests the pointer against this
            {...{ [CALENDAR_DATE_ATTRIBUTE]: day.toISOString() }}
            className={cn(
              'flex h-full min-h-12 flex-col gap-1 py-2 transition-colors',
              edgeResize && isDayInRange(day, edgeResize.previewStart, edgeResize.previewEnd) && 'bg-primary/10 ring-primary/30 ring-1 ring-inset' // prettier-ignore
            )}
          >
            {eventRows.map((row, rowIndex) => {
              const event = row.find((e) => e.startIndex <= dayIndex && e.endIndex >= dayIndex)

              if (!event) {
                //! prefixed, an event code and a row index collide otherwise, both render as siblings here
                return <div key={`empty-${rowIndex}-${dayIndex}`} className='h-6.5 shrink-0' />
              }

              let position: 'first' | 'middle' | 'last' | 'none' = 'none'

              if (dayIndex === event.startIndex && dayIndex === event.endIndex) {
                position = 'none'
              } else if (dayIndex === event.startIndex) {
                position = 'first'
              } else if (dayIndex === event.endIndex) {
                position = 'last'
              } else {
                position = 'middle'
              }

              //! the same fixed height box as the spacer, so a row lines up whether it holds a badge or a gap
              return (
                <div key={`event-${event.id}-${dayIndex}`} className='h-6.5 shrink-0'>
                  <FullCalendarMonthEventBadge event={event} cellDate={startOfDay(day)} position={position} />
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
