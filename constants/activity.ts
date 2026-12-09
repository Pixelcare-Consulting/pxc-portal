import type { ActivityType, TaskStatus } from '@/prisma/generated/client'
import { PERMISSIONS_ALLOWED_ACTIONS } from '@/constants/permission'

export const ACTIVITY_PAGE_SIZE = 10
export const ACTIVITY_AVATAR_MAX = 4

//* system event types, codes come from toRefCode
export const CALENDAR_EVENT_TYPE_CODES = { TASK: 'TASK' } as const

//* url params for the selected activity and the open form
export const ACTIVITY_SEARCH_PARAMS = { ACTIVITY: 'activity', FORM: 'activityForm' } as const

//* the form param value when adding, editing uses the code
export const ACTIVITY_FORM_ADD = { TASK: 'add-task', EVENT: 'add-event' } as const

export const ACTIVITY_TYPE_OPTIONS: { value: ActivityType; label: string }[] = [
  { value: 'TASK', label: 'Task' },
  { value: 'EVENT', label: 'Event' }
]

export const TASK_STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'OPEN', label: 'Open' },
  { value: 'DONE', label: 'Done' },
  { value: 'CANCELLED', label: 'Cancelled' }
]

//* the permission action each status change needs
export const TASK_STATUS_ACTIONS: Record<TaskStatus, string> = {
  DONE: PERMISSIONS_ALLOWED_ACTIONS.COMPLETE,
  OPEN: PERMISSIONS_ALLOWED_ACTIONS.REOPEN,
  CANCELLED: PERMISSIONS_ALLOWED_ACTIONS.CANCEL
}

//* overdue is worked out from the due time, so it filters as yes or no
export const ACTIVITY_OVERDUE_FILTER_ID = 'isOverdue'

export const ACTIVITY_OVERDUE_OPTIONS = [
  { label: 'Yes', value: 'Yes' },
  { label: 'No', value: 'No' }
]