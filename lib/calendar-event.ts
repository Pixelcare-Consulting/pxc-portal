import { endOfDay, format, isEqual, isSameDay, startOfDay } from 'date-fns'

import type { Prisma, TaskStatus } from '@/prisma/generated/client'
import type { CalendarEventWithInclude } from '@/actions/calendar-event'
import type { FullCalendarEvent } from '@/types/full-calendar'
import { SUPER_USER_ROLE_KEY } from '@/constants/role'
import { CALENDAR_SEARCH_PARAMS, CALENDAR_URL_DATE_FORMAT } from '@/constants/full-calendar'
import { ActivityViewer, getActivityVisibilityWhere } from '@/lib/activity'

//* prisma rows to the shape the views read, an event wears its type's color
//! an activity's event is locked, it changes only through its activity
export function toFullCalendarEvents(rows: CalendarEventWithInclude[]): FullCalendarEvent<CalendarEventWithInclude>[] {
  return rows.map((row) => ({
    id: row.code,
    title: row.title,
    description: row.description ?? '',
    startDate: new Date(row.startDate).toISOString(),
    endDate: new Date(row.endDate).toISOString(),
    isAllDay: row.isAllDay,
    color: row.type?.color,
    typeName: row.type?.name,
    isDeleted: !!row.deletedAt,
    isLocked: !!row.activity,
    isCancelled: row.isCancelled,
    data: row
  }))
}

//* opens the calendar on the event's day with its details showing
export function getCalendarEventHref(code: number, startDate: Date) {
  const params = new URLSearchParams({
    [CALENDAR_SEARCH_PARAMS.DATE]: format(startDate, CALENDAR_URL_DATE_FORMAT),
    [CALENDAR_SEARCH_PARAMS.EVENT]: String(code)
  })

  return `/calendar?${params.toString()}`
}

//* the super user sees every event
//* everyone else sees calendar events they created or take part in, and activity events the activity rule allows
export function getCalendarEventVisibilityWhere(viewer: ActivityViewer): Prisma.CalendarEventWhereInput {
  if (viewer.roleKey === SUPER_USER_ROLE_KEY) return {}

  const { userCode } = viewer

  return {
    OR: [
      { activity: null, OR: [{ createdBy: userCode }, { participants: { some: { userCode } } }] },
      { activity: { is: getActivityVisibilityWhere(viewer) } }
    ]
  }
}

//! run in the browser, startOfDay on the server uses the server's time zone and moves the day
//* an all day range covers whole days, the end is inclusive so isSameDay still reads one day
export function normalizeAllDayRange(startDate: Date, endDate: Date, isAllDay: boolean) {
  if (!isAllDay) return { startDate, endDate }
  return { startDate: startOfDay(startDate), endDate: endOfDay(endDate) }
}

//* one line schedule, a single day says its date once
export function formatEventSchedule(startDate: Date, endDate: Date, isAllDay: boolean) {
  const start = new Date(startDate)
  const end = new Date(endDate)

  if (isAllDay) {
    return isSameDay(start, end) ? `${format(start, 'PP')}, all day` : `${format(start, 'PP')} - ${format(end, 'PP')}, all day`
  }

  //* same start and end shows one time
  if (isEqual(start, end)) return format(start, 'PPp')

  return isSameDay(start, end) ? `${format(start, 'PPp')} - ${format(end, 'p')}` : `${format(start, 'PPp')} - ${format(end, 'PPp')}`
}

export function formatTaskDue(dueDate: Date, isAllDay: boolean) {
  const due = new Date(dueDate)
  return isAllDay ? `Due ${format(due, 'PP')}, all day` : `Due ${format(due, 'PPp')}`
}

//* an all day task is due at the end of its day
export function isTaskOverdue(task: { status: TaskStatus | null; dueDate: Date; isAllDay: boolean }, now: Date = new Date()) {
  if (task.status !== 'OPEN') return false

  const due = new Date(task.dueDate)
  const deadline = task.isAllDay ? endOfDay(due) : due

  return now > deadline
}
