'use client'

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { addMinutes, isValid, parseISO, set, startOfDay } from 'date-fns'

import { FullCalendarDnDContext, type FullCalendarEdgeResize, type FullCalendarEdgeResizeEdge } from '@/contexts/full-calendar-dnd'
import { CALENDAR_DATE_ATTRIBUTE, DEFAULT_TIMED_DURATION_MINUTES } from '@/constants/full-calendar'
import { useDragAutoScroll } from '@/hooks/full-calendar/use-drag-auto-scroll'
import { isBannerEvent } from '@/lib/full-calendar'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { FullCalendarEvent } from '@/types/full-calendar'

export type FullCalendarDnDProviderProps = { children: ReactNode }

//* the day under the pointer, every cell and banner column tags itself with its own date
function findDayUnderPointer(clientX: number, clientY: number) {
  const element = document.elementFromPoint(clientX, clientY)
  const value = element?.closest(`[${CALENDAR_DATE_ATTRIBUTE}]`)?.getAttribute(CALENDAR_DATE_ATTRIBUTE)

  if (!value) return null

  const day = parseISO(value)
  return isValid(day) ? day : null
}

//* the calendar day changes, the clock time the user set is carried over untouched
function withTimeOf(day: Date, source: Date) {
  return set(startOfDay(day), { hours: source.getHours(), minutes: source.getMinutes(), seconds: source.getSeconds(), milliseconds: 0 })
}

function moveEdgeTo(state: FullCalendarEdgeResize, targetDay: Date): FullCalendarEdgeResize {
  const start = parseISO(state.event.startDate)
  const end = parseISO(state.event.endDate)

  //! clamped rather than swapped, the form schema refuses a start that falls after its end
  if (state.edge === 'start') {
    const previewStart = withTimeOf(targetDay, start)
    return { ...state, previewStart: previewStart > end ? end : previewStart, previewEnd: end }
  }

  const previewEnd = withTimeOf(targetDay, end)
  return { ...state, previewStart: start, previewEnd: previewEnd < start ? start : previewEnd }
}

export function FullCalendarDnDProvider({ children }: FullCalendarDnDProviderProps) {
  const { onEventDrop, onEventResize } = useFullCalendar()
  const [dragState, setDragState] = useState<{
    draggedEvent: FullCalendarEvent | null
    isDragging: boolean
  }>({ draggedEvent: null, isDragging: false })

  const startDrag = useCallback((event: FullCalendarEvent) => {
    setDragState({ draggedEvent: event, isDragging: true })
  }, [])

  const endDrag = useCallback(() => {
    setDragState({ draggedEvent: null, isDragging: false })
  }, [])

  const calculateNewDates = useCallback((event: FullCalendarEvent, targetDate: Date, hour?: number, minute?: number) => {
    const originalStart = new Date(event.startDate)
    const originalEnd = new Date(event.endDate)

    //* an hour means a week or day time slot, a month cell has no time to drop onto
    const isTimeSlot = hour !== undefined

    const newStart = new Date(targetDate)

    if (isTimeSlot) newStart.setHours(hour, minute || 0, 0, 0)
    else newStart.setHours(originalStart.getHours(), originalStart.getMinutes(), 0, 0)

    //! anything out of the banner collapses when it lands on a time slot, its span would swallow the grid
    //* all day or just running past midnight, either way it becomes a plain timed event at the drop point
    if (isBannerEvent(event) && isTimeSlot) {
      return { newStart, newEnd: addMinutes(newStart, DEFAULT_TIMED_DURATION_MINUTES), isAllDay: false }
    }

    //* every other drop just moves the event, its length and its all day flag stay put
    const duration = originalEnd.getTime() - originalStart.getTime()

    return { newStart, newEnd: new Date(newStart.getTime() + duration), isAllDay: !!event.isAllDay }
  }, [])

  const isSamePosition = useCallback((date1: Date, date2: Date) => {
    return date1.getTime() === date2.getTime()
  }, [])

  const handleEventDrop = useCallback(
    (targetDate: Date, hour?: number, minute?: number) => {
      const { draggedEvent } = dragState
      if (!draggedEvent) return

      const { newStart, newEnd, isAllDay } = calculateNewDates(draggedEvent, targetDate, hour, minute)
      const originalStart = new Date(draggedEvent.startDate)

      //* dropped in the same spot and still the same kind, so nothing changed
      if (isSamePosition(originalStart, newStart) && isAllDay === !!draggedEvent.isAllDay) {
        endDrag()
        return
      }

      //* the host writes the change and decides what to say about it
      onEventDrop?.(draggedEvent, newStart, newEnd, isAllDay)
      endDrag()
    },
    [dragState, calculateNewDates, isSamePosition, endDrag, onEventDrop]
  )

  const [edgeResize, setEdgeResize] = useState<FullCalendarEdgeResize | null>(null)

  //! the window listeners read the live range from here, state would be a render behind the pointer
  const edgeResizeRef = useRef<FullCalendarEdgeResize | null>(null)

  const startEdgeResize = useCallback((event: FullCalendarEvent, edge: FullCalendarEdgeResizeEdge) => {
    const next: FullCalendarEdgeResize = { event, edge, previewStart: parseISO(event.startDate), previewEnd: parseISO(event.endDate) }

    edgeResizeRef.current = next
    setEdgeResize(next)
  }, [])

  const isEdgeResizing = edgeResize !== null

  //* a drag that reaches the top or bottom of the grid scrolls it, the browser will not do this for an inner scroller
  useDragAutoScroll(dragState.isDragging || isEdgeResizing)

  //! bound to the window, the pointer leaves the grip the moment the drag starts
  useEffect(() => {
    if (!isEdgeResizing) return

    const handlePointerMove = (pointerEvent: PointerEvent) => {
      const current = edgeResizeRef.current
      if (!current) return

      const targetDay = findDayUnderPointer(pointerEvent.clientX, pointerEvent.clientY)
      if (!targetDay) return

      const next = moveEdgeTo(current, targetDay)

      //* the pointer crosses many pixels per day, only a new day is worth a render
      const isUnchanged =
        next.previewStart.getTime() === current.previewStart.getTime() && next.previewEnd.getTime() === current.previewEnd.getTime()

      if (isUnchanged) return

      edgeResizeRef.current = next
      setEdgeResize(next)
    }

    const handlePointerUp = () => {
      const current = edgeResizeRef.current

      edgeResizeRef.current = null
      setEdgeResize(null)

      if (!current) return

      const originalStart = parseISO(current.event.startDate)
      const originalEnd = parseISO(current.event.endDate)

      //* released on the day it started, nothing to save
      if (current.previewStart.getTime() === originalStart.getTime() && current.previewEnd.getTime() === originalEnd.getTime()) return

      //* the same callback the week and day blocks fire, so it lands in the host's confirm flow
      onEventResize?.(current.event, current.previewStart, current.previewEnd)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [isEdgeResizing, onEventResize])

  const value = useMemo(
    () => ({
      draggedEvent: dragState.draggedEvent,
      isDragging: dragState.isDragging,
      startDrag,
      endDrag,
      handleEventDrop,
      edgeResize,
      startEdgeResize
    }),
    [dragState, startDrag, endDrag, handleEventDrop, edgeResize, startEdgeResize]
  )

  return <FullCalendarDnDContext.Provider value={value}>{children}</FullCalendarDnDContext.Provider>
}
