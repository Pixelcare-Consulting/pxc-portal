import { CALENDAR_AGENDA_GROUP_BY, CALENDAR_BADGE_VARIANTS, CALENDAR_VIEW_MODES } from '@/constants/full-calendar'
import { BadgeColor } from '@/constants/color'

export type FullCalendarViewMode = (typeof CALENDAR_VIEW_MODES)[number]

//* the repo wide badge palette, reference colors drop straight in
export type FullCalendarEventColor = BadgeColor
export type FullCalendarBadgeVariant = (typeof CALENDAR_BADGE_VARIANTS)[number]
export type FullCalendarAgendaGroupBy = (typeof CALENDAR_AGENDA_GROUP_BY)[number]

//* generic so new database columns never touch the calendar, the raw row rides along in `data`
//* a badge palette value, blank falls back at render time
export type FullCalendarEvent<TData = unknown> = {
  id: number
  startDate: string
  endDate: string
  title: string
  description?: string
  color?: string | null
  //* what the event is, the color falls back to this type's own
  typeName?: string
  isAllDay?: boolean
  //* a soft deleted event, it drops its type color and stops being draggable
  isDeleted?: boolean
  //* owned elsewhere, it keeps its color but nothing can change it here
  isLocked?: boolean
  //* keeps its color but fades, struck through, and stops being draggable
  isCancelled?: boolean
  data?: TData
}

//* each slot falls back to the built in markup when the host leaves it out
//* the body of the details dialog, the host reaches into its own columns through `data`
export type FullCalendarRenderSlots<TData = unknown> = {
  renderEventBadge?: (event: FullCalendarEvent<TData>) => React.ReactNode
  renderEventBlock?: (event: FullCalendarEvent<TData>) => React.ReactNode
  renderAgendaItem?: (event: FullCalendarEvent<TData>) => React.ReactNode
  renderEventDetails?: (event: FullCalendarEvent<TData>) => React.ReactNode
  //* extra rows under the details body, the built in one or the host's
  renderEventDetailsFooter?: (event: FullCalendarEvent<TData>) => React.ReactNode
}

export type FullCalendarCell = {
  day: number
  isCurrentMonth: boolean
  date: Date
}

//* the host's own rules, false takes the matching action out of the calendar for good
export type FullCalendarPermissions = {
  canCreate?: boolean
  canEdit?: boolean
  canDelete?: boolean
  canRestore?: boolean
  canView?: boolean
  canCancel?: boolean
  canReopen?: boolean
}
