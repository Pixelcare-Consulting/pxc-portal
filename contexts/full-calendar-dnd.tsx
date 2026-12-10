'use client'

import { createContext } from 'react'

import { FullCalendarEvent } from '@/types/full-calendar'

//* the left grip moves the start, the right grip moves the end, never both
export type FullCalendarEdgeResizeEdge = 'start' | 'end'

//* a day by day resize, the month grid and the all day banner have no pixels per hour to measure against
export type FullCalendarEdgeResize = {
  event: FullCalendarEvent
  edge: FullCalendarEdgeResizeEdge
  //* the range the highlight draws, the host only hears about it on pointer up
  previewStart: Date
  previewEnd: Date
}

export type FullCalendarDnDContextValue = {
  draggedEvent: FullCalendarEvent | null
  isDragging: boolean
  startDrag: (event: FullCalendarEvent) => void
  endDrag: () => void
  handleEventDrop: (date: Date, hour?: number, minute?: number) => void
  edgeResize: FullCalendarEdgeResize | null
  startEdgeResize: (event: FullCalendarEvent, edge: FullCalendarEdgeResizeEdge) => void
}

export const FullCalendarDnDContext = createContext<FullCalendarDnDContextValue | undefined>(undefined)
