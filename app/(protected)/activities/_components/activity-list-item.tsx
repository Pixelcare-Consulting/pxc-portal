'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { WordsHighlighter } from '@/components/words-highlighter'
import { AvatarList } from '@/components/avatar-list'
import CanView from '@/components/rbac/can-view'
import { formatEventSchedule, formatTaskDue, isTaskOverdue } from '@/lib/calendar-event'
import { toBadgeVariant } from '@/lib/color'
import { SOFT_DELETED_ROW_CLASS_NAME } from '@/lib/data-table'
import { cn } from '@/lib/utils'
import { TASK_STATUS_OPTIONS } from '@/constants/activity'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import type { ActivityWithInclude } from '@/actions/activity'
import type { TaskStatus } from '@/prisma/generated/client'

const TASK_STATUS_VARIANTS = { OPEN: 'blue', DONE: 'green', CANCELLED: 'red' } as const

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const label = TASK_STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status
  return <Badge variant={TASK_STATUS_VARIANTS[status]}>{label}</Badge>
}

type ActivityListItemProps = {
  activity: ActivityWithInclude
  isSelected: boolean
  isLast: boolean
  highlight?: string
  onSelect: (activity: ActivityWithInclude) => void
  onRestore: (activity: ActivityWithInclude) => void
}

export default function ActivityListItem({ activity, isSelected, isLast, highlight, onSelect, onRestore }: ActivityListItemProps) {
  const { calendarEvent } = activity

  const isTask = activity.type === 'TASK'
  const isDone = isTask && activity.status === 'DONE'
  const isCancelled = calendarEvent.isCancelled
  const isDeleted = !!activity.deletedAt

  const isOverdue =
    isTask && !isDeleted && isTaskOverdue({ status: activity.status, dueDate: calendarEvent.startDate, isAllDay: calendarEvent.isAllDay })

  const users = isTask ? (activity.assignee ? [activity.assignee] : []) : calendarEvent.participants.map((participant) => participant.user)

  return (
    <div className='flex gap-2.5'>
      {/* //* the rail, a type icon per entry with the line running on to the next */}
      <div className='flex flex-col items-center pt-2.5'>
        <span className='bg-muted text-muted-foreground ring-background flex size-8 shrink-0 items-center justify-center rounded-full ring-4'>
          {isDone ? <Icons.check className='size-4' /> : isTask ? <Icons.task className='size-4' /> : <Icons.event className='size-4' />}
        </span>
        {!isLast && <span className='bg-border mt-1 w-px flex-1' />}
      </div>

      <div
        role='button'
        tabIndex={0}
        onClick={() => onSelect(activity)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect(activity)
          }
        }}
        className={cn(
          'hover:border-primary focus-visible:ring-ring mb-2 flex min-w-0 flex-1 cursor-pointer flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-2',
          isSelected && 'border-primary bg-primary/5 ring-primary ring-1',
          isCancelled && 'opacity-60',
          isDeleted && 'opacity-75'
        )}
      >
        <div className={cn('min-w-0', isDeleted && SOFT_DELETED_ROW_CLASS_NAME)}>
          <TooltipWrapper label={activity.title}>
            <p className={cn('truncate text-sm font-semibold', isDone && 'text-muted-foreground line-through')}>
              <WordsHighlighter value={activity.title} highlight={highlight} />
            </p>
          </TooltipWrapper>

          <p className={cn('text-muted-foreground truncate text-xs', isOverdue && 'text-destructive font-medium')}>
            {isTask
              ? formatTaskDue(calendarEvent.startDate, calendarEvent.isAllDay)
              : formatEventSchedule(calendarEvent.startDate, calendarEvent.endDate, calendarEvent.isAllDay)}
            {isOverdue && ' · Overdue'}
          </p>
        </div>

        {/* //* descriptions hide on the narrow two column layout */}
        {activity.description && (
          <TooltipWrapper label={activity.description} labelClassName='max-w-80 whitespace-pre-line'>
            <p className='text-muted-foreground line-clamp-2 text-xs wrap-break-word @min-[640px]:@max-[899px]:hidden'>
              <WordsHighlighter value={activity.description} highlight={highlight} />
            </p>
          </TooltipWrapper>
        )}

        <div className='flex flex-wrap items-center gap-1.5'>
          {isTask ? (
            <>
              {activity.priority && <Badge variant={toBadgeVariant(activity.priority.color)}>{activity.priority.name}</Badge>}
              {activity.status && <TaskStatusBadge status={activity.status} />}
            </>
          ) : (
            <>
              <Badge variant={toBadgeVariant(calendarEvent.type.color)}>{calendarEvent.type.name}</Badge>
              {isCancelled && <Badge variant='red'>Cancelled</Badge>}
            </>
          )}

          {isDeleted && <Badge variant='destructive'>Deleted by {activity.deletedByUser?.name ?? 'unknown'}</Badge>}

          {/* //* restore takes the right end on a deleted entry */}
          {!isDeleted && <AvatarList users={users} className='ml-auto' />}

          {isDeleted && (
            <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
              <Button
                type='button'
                variant='outline'
                size='xs'
                className='ml-auto'
                onClick={(event) => {
                  event.stopPropagation()
                  onRestore(activity)
                }}
              >
                <Icons.restore /> Restore
              </Button>
            </CanView>
          )}
        </div>
      </div>
    </div>
  )
}
