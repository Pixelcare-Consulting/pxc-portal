import { endOfDay, format, isSameDay, startOfDay } from 'date-fns'

import type { TaskStatus } from '@/prisma/generated/client'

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
