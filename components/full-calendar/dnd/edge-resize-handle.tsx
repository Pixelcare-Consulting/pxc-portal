'use client'

import { cn } from '@/lib/utils'
import { FullCalendarEvent } from '@/types/full-calendar'
import { useFullCalendarDnD } from '@/hooks/full-calendar/use-full-calendar-dnd'
import type { FullCalendarEdgeResizeEdge } from '@/contexts/full-calendar-dnd'

type EdgeResizeHandleProps = {
  event: FullCalendarEvent
  edge: FullCalendarEdgeResizeEdge
}

//* the week and day grab bar turned on its side, same fade in on hover
const HANDLE_CLASS =
  'absolute inset-y-0 z-20 w-2.5 cursor-ew-resize touch-none before:absolute before:inset-y-1 before:left-1/2 before:w-1 before:-translate-x-1/2 before:rounded-full before:bg-current before:opacity-0 before:transition-opacity group-hover/badge:before:opacity-30 hover:before:opacity-70'

export function EdgeResizeHandle({ event, edge }: EdgeResizeHandleProps) {
  const { startEdgeResize } = useFullCalendarDnD()

  return (
    <span
      role='presentation'
      //! the badge body owns the html5 move drag, this grip must never start one
      draggable={false}
      className={cn(HANDLE_CLASS, edge === 'start' ? '-left-px' : '-right-px')}
      onPointerDown={(pointerEvent) => {
        //* preventDefault stops the drag, stopPropagation keeps the cell from treating it as a click
        pointerEvent.preventDefault()
        pointerEvent.stopPropagation()
        startEdgeResize(event, edge)
      }}
      onClick={(clickEvent) => clickEvent.stopPropagation()}
    />
  )
}
