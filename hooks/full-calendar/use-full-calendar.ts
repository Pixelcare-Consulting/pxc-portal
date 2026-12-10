import { useContext } from 'react'

import { FullCalendarContext, FullCalendarContextValue } from '@/contexts/full-calendar'

export function useFullCalendar(): FullCalendarContextValue {
  const context = useContext(FullCalendarContext)
  if (!context) throw new Error('useFullCalendar must be used within a FullCalendarProvider.')
  return context
}
