import { useContext } from 'react'

import { FullCalendarDnDContext, FullCalendarDnDContextValue } from '@/contexts/full-calendar-dnd'

export function useFullCalendarDnD(): FullCalendarDnDContextValue {
  const context = useContext(FullCalendarDnDContext)
  if (!context) throw new Error('useFullCalendarDnD must be used within a FullCalendarDnDProvider.')
  return context
}
