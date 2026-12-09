import { subDays } from 'date-fns'

import type { Prisma } from '@/prisma/generated/client'
import { SUPER_USER_ROLE_KEY } from '@/constants/role'
import { ACTIVITY_OVERDUE_FILTER_ID } from '@/constants/activity'

export type ActivityViewer = { userCode: number; roleKey: string }

//* the super user sees every activity
//* everyone else sees tasks assigned to them, and events they take part in or created
export function getActivityVisibilityWhere(viewer: ActivityViewer): Prisma.ActivityWhereInput {
  if (viewer.roleKey === SUPER_USER_ROLE_KEY) return {}

  const { userCode } = viewer

  return {
    OR: [
      { type: 'TASK', assigneeCode: userCode },
      { type: 'EVENT', createdBy: userCode },
      { type: 'EVENT', calendarEvent: { participants: { some: { userCode } } } }
    ]
  }
}

//* same rule as isTaskOverdue, an open task past its due time
//! an all day task is stored at local midnight, so a day is added instead of using the server's endOfDay
export function getOverdueWhere(now: Date = new Date()): Prisma.ActivityWhereInput {
  return {
    type: 'TASK',
    status: 'OPEN',
    OR: [
      { calendarEvent: { isAllDay: false, startDate: { lt: now } } },
      { calendarEvent: { isAllDay: true, startDate: { lte: subDays(now, 1) } } }
    ]
  }
}

//* overdue has no column, so its yes or no pick becomes the overdue rule
export function splitOverdueFilter(columnFilters: { id: string; value: unknown }[]) {
  const otherFilters = columnFilters.filter((filter) => filter.id !== ACTIVITY_OVERDUE_FILTER_ID)
  const picked = columnFilters.find((filter) => filter.id === ACTIVITY_OVERDUE_FILTER_ID)?.value
  const values = Array.isArray(picked) ? picked : []

  const isYes = values.includes('Yes')
  const isNo = values.includes('No')

  //* both or neither picked means no filter
  if (isYes === isNo) return { otherFilters, overdueWhere: null }

  const overdueWhere: Prisma.ActivityWhereInput = isYes ? getOverdueWhere() : { NOT: getOverdueWhere() }

  return { otherFilters, overdueWhere }
}