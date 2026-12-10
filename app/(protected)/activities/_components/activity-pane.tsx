'use client'

import Link from 'next/link'
import { useAction } from 'next-safe-action/hooks'
import { toast } from 'sonner'
import type { Value } from 'platejs'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { WordsHighlighter } from '@/components/words-highlighter'
import { AvatarList } from '@/components/avatar-list'
import { RichTextEditor } from '@/components/editor/rich-text-editor'
import EmptyState from '@/components/empty-state'
import AlertModal from '@/components/alert-modal'
import RelativeDate from '@/components/relative-date'
import CanView from '@/components/rbac/can-view'
import { useConfirmAction } from '@/hooks/use-confirm-action'
import { formatEventSchedule, formatTaskDue, isTaskOverdue } from '@/lib/calendar-event'
import { toBadgeVariant } from '@/lib/color'
import { cn } from '@/lib/utils'
import { ACTIVITY_TYPE_OPTIONS } from '@/constants/activity'
import { FILE_ATTACHMENT_MODULES } from '@/constants/file-attachment'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { deleteActivityClient, restoreActivityClient, updateActivityStatusClient } from '@/actions/activity'
import type { ActivityWithInclude } from '@/actions/activity'
import type { TaskStatus } from '@/prisma/generated/client'
import { TaskStatusBadge } from './activity-list-item'

type ActivityPaneProps = {
  activity: ActivityWithInclude | null
  isLoading: boolean
  currentUserCode: number | null
  highlight?: string
  //* the activities pages show which opportunity it belongs to
  isShowOpportunity?: boolean
  onEdit: (activity: ActivityWithInclude) => void
  onBack: () => void
  onChanged: () => void
}

const STATUS_MESSAGES: Record<TaskStatus, string> = {
  OPEN: 'Reopening task...',
  DONE: 'Marking task as done...',
  CANCELLED: 'Cancelling task...'
}

export default function ActivityPane({
  activity,
  isLoading,
  currentUserCode,
  highlight,
  isShowOpportunity,
  onEdit,
  onBack,
  onChanged
}: ActivityPaneProps) {
  const canAssign = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.ASSIGN, isReturnBoolean: true })
  const canComplete = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.COMPLETE, isReturnBoolean: true })
  const canReopen = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.REOPEN, isReturnBoolean: true })
  const canCancel = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.CANCEL, isReturnBoolean: true })

  const statusAction = useAction(updateActivityStatusClient)
  const deleteAction = useAction(deleteActivityClient)
  const restoreAction = useAction(restoreActivityClient)

  const deleteConfirm = useConfirmAction<{ code: number; title: string }>()

  const handleStatusChange = (status: TaskStatus) => {
    if (!activity) return

    toast.promise(statusAction.executeAsync({ code: activity.code, status }), {
      loading: STATUS_MESSAGES[status],
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to update the task status!', unExpectedError: true }

        if (!result.error) {
          onChanged()
          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  const handleConfirmDelete = () => {
    if (!deleteConfirm.target) return

    const { code } = deleteConfirm.target
    deleteConfirm.close()

    toast.promise(deleteAction.executeAsync({ code }), {
      loading: 'Deleting activity...',
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to delete activity!', unExpectedError: true }

        if (!result.error) {
          onChanged()
          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  const handleRestore = () => {
    if (!activity) return

    toast.promise(restoreAction.executeAsync({ code: activity.code }), {
      loading: 'Restoring activity...',
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to restore activity!', unExpectedError: true }

        if (!result.error) {
          onChanged()
          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  if (isLoading && !activity) {
    return (
      <div className='text-muted-foreground flex h-full min-h-80 items-center justify-center gap-2 py-10 text-sm'>
        <Icons.spinner className='size-4 animate-spin' />
        <h3 className='text-base font-semibold'>Loading...</h3>
      </div>
    )
  }

  if (!activity) {
    return (
      <EmptyState
        icon={<Icons.event />}
        title='Select an activity'
        description='Pick a task or event on the left to see its details here.'
      />
    )
  }

  const { calendarEvent } = activity

  const isTask = activity.type === 'TASK'
  const isDeleted = !!activity.deletedAt
  const isOpenTask = isTask && activity.status === 'OPEN'
  const canChangeStatus = isTask && !isDeleted && (canAssign || activity.assigneeCode === currentUserCode)
  const isOverdue =
    isTask && !isDeleted && isTaskOverdue({ status: activity.status, dueDate: calendarEvent.startDate, isAllDay: calendarEvent.isAllDay })
  const typeLabel = ACTIVITY_TYPE_OPTIONS.find((option) => option.value === activity.type)?.label ?? activity.type
  const participants = calendarEvent.participants.map((participant) => participant.user)

  return (
    <div className='flex h-full min-h-0 flex-col'>
      {/* //* sticky header, title and actions */}
      <div className='flex shrink-0 flex-col gap-1 border-b p-4'>
        <div className='flex items-start gap-2'>
          <Button type='button' variant='ghost' size='icon-sm' className='-ml-1 shrink-0 @min-[640px]:hidden' onClick={onBack}>
            <Icons.arrowLeft />
          </Button>

          <h2 className={cn('min-w-0 flex-1 text-base font-semibold wrap-break-word', isDeleted && 'line-through')}>
            <WordsHighlighter value={activity.title} highlight={highlight} />
          </h2>

          <div className='flex shrink-0 items-center gap-1.5'>
            {isOpenTask && canChangeStatus && canComplete && (
              <TooltipWrapper label='Mark as done'>
                <Button type='button' size='sm' onClick={() => handleStatusChange('DONE')} disabled={statusAction.isExecuting}>
                  <Icons.check /> <span className='hidden @min-[900px]:inline'>Mark as done</span>
                </Button>
              </TooltipWrapper>
            )}

            {!isDeleted && (
              <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                <TooltipWrapper label='Edit'>
                  <Button type='button' variant='outline' size='sm' onClick={() => onEdit(activity)}>
                    <Icons.pencil /> <span className='hidden @min-[900px]:inline'>Edit</span>
                  </Button>
                </TooltipWrapper>
              </CanView>
            )}

            {isDeleted && (
              <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
                <TooltipWrapper label='Restore'>
                  <Button type='button' variant='outline' size='sm' onClick={handleRestore} disabled={restoreAction.isExecuting}>
                    <Icons.restore /> <span className='hidden @min-[900px]:inline'>Restore</span>
                  </Button>
                </TooltipWrapper>
              </CanView>
            )}

            {!isDeleted && (
              <DropdownMenu>
                <TooltipWrapper label='More Options'>
                  <DropdownMenuTrigger asChild>
                    <Button type='button' variant='ghost' size='icon-sm'>
                      <Icons.ellipsisVertical />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipWrapper>

                <DropdownMenuContent className='w-auto min-w-32' align='end'>
                  {canChangeStatus && canReopen && activity.status !== 'OPEN' && (
                    <DropdownMenuItem onClick={() => handleStatusChange('OPEN')}>
                      <Icons.restore /> Reopen
                    </DropdownMenuItem>
                  )}

                  {canChangeStatus && canCancel && activity.status === 'OPEN' && (
                    <DropdownMenuItem onClick={() => handleStatusChange('CANCELLED')}>
                      <Icons.ban /> Cancel task
                    </DropdownMenuItem>
                  )}

                  <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.DELETE}>
                    <DropdownMenuItem
                      variant='destructive'
                      onClick={() => deleteConfirm.open({ code: activity.code, title: activity.title })}
                    >
                      <Icons.trash /> Delete
                    </DropdownMenuItem>
                  </CanView>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        <div className='flex flex-wrap items-center gap-1.5 pb-2'>
          <Badge variant='outline'>{typeLabel}</Badge>
          {isTask ? (
            <>
              {activity.priority && <Badge variant={toBadgeVariant(activity.priority.color)}>{activity.priority.name}</Badge>}
              {activity.status && <TaskStatusBadge status={activity.status} />}
              {isOverdue && <Badge variant='destructive'>Overdue</Badge>}
            </>
          ) : (
            <Badge variant={toBadgeVariant(calendarEvent.type.color)}>{calendarEvent.type.name}</Badge>
          )}
          {isDeleted && <Badge variant='destructive'>Deleted by {activity.deletedByUser?.name ?? 'unknown'}</Badge>}
        </div>

        {/* //* audit fields sit in the header so the body gets the height */}
        <div className='text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs'>
          <span className='flex min-w-0 items-center gap-1'>
            <Icons.clock className='size-3 shrink-0' />
            <span className='shrink-0 font-medium'>Created At:</span>
            <span className='text-foreground truncate font-semibold'>
              <RelativeDate value={activity.createdAt} />
            </span>
          </span>
          <span className='flex min-w-0 items-center gap-1'>
            <Icons.user className='size-3 shrink-0' />
            <span className='shrink-0 font-medium'>Created By:</span>
            <span className='text-foreground truncate font-semibold'>{activity.createdByUser?.name ?? '—'}</span>
          </span>
          <span className='flex min-w-0 items-center gap-1'>
            <Icons.pencil className='size-3 shrink-0' />
            <span className='shrink-0 font-medium'>Last Activity At:</span>
            <span className='text-foreground truncate font-semibold'>
              <RelativeDate value={activity.updatedAt} />
            </span>
          </span>
          <span className='flex min-w-0 items-center gap-1'>
            <Icons.user className='size-3 shrink-0' />
            <span className='shrink-0 font-medium'>Last Activity By:</span>
            <span className='text-foreground truncate font-semibold'>{activity.updatedByUser?.name ?? '—'}</span>
          </span>
        </div>
      </div>

      {/* //* only the middle scrolls */}
      <div className='min-h-0 flex-1 overflow-y-auto p-4'>
        <div className='flex flex-col gap-4'>
          <div className='grid grid-cols-2 gap-4 @max-[640px]:grid-cols-1'>
            <div className='flex min-w-0 flex-col gap-1'>
              <span className='text-muted-foreground text-xs font-medium'>{isTask ? 'Due' : 'When'}</span>
              <span className={cn('text-sm font-medium', isOverdue && 'text-destructive')}>
                {isTask
                  ? formatTaskDue(calendarEvent.startDate, calendarEvent.isAllDay).replace(/^Due /, '')
                  : formatEventSchedule(calendarEvent.startDate, calendarEvent.endDate, calendarEvent.isAllDay)}
              </span>
            </div>

            <div className='flex min-w-0 flex-col gap-1'>
              <span className='text-muted-foreground text-xs font-medium'>{isTask ? 'Assigned To' : 'Participants'}</span>
              {isTask ? (
                activity.assignee ? (
                  <span className='flex items-center gap-2 text-sm font-medium'>
                    <AvatarList users={[activity.assignee]} />
                    <span className='truncate'>{activity.assignee.name}</span>
                  </span>
                ) : (
                  <span className='text-muted-foreground text-sm'>—</span>
                )
              ) : participants.length > 0 ? (
                <AvatarList users={participants} size='md' />
              ) : (
                <span className='text-muted-foreground text-sm'>No participants</span>
              )}
            </div>
          </div>

          {isShowOpportunity && activity.opportunity && (
            <div className='flex min-w-0 flex-col gap-1'>
              <span className='text-muted-foreground text-xs font-medium'>Opportunity</span>
              <Link
                href={`/opportunities/${activity.opportunity.code}/view?tab=2&activity=${activity.code}`}
                className='text-primary truncate text-sm font-medium hover:underline'
              >
                {activity.opportunity.title}
              </Link>
            </div>
          )}

          {/* //* an opportunity's lead or business partner, otherwise a general event's own lead */}
          {activity.opportunity?.lead ? (
            <div className='flex min-w-0 flex-col gap-1'>
              <span className='text-muted-foreground text-xs font-medium'>Lead</span>
              <span className='truncate text-sm font-medium'>{activity.opportunity.lead.name}</span>
            </div>
          ) : activity.opportunity?.cardCode ? (
            <div className='flex min-w-0 flex-col gap-1'>
              <span className='text-muted-foreground text-xs font-medium'>Business Partner</span>
              <span className='truncate text-sm font-medium'>
                {activity.opportunity.cardName} ({activity.opportunity.cardCode})
              </span>
            </div>
          ) : (
            !activity.opportunity &&
            calendarEvent.lead && (
              <div className='flex min-w-0 flex-col gap-1'>
                <span className='text-muted-foreground text-xs font-medium'>Lead</span>
                <span className='truncate text-sm font-medium'>{calendarEvent.lead.name}</span>
              </div>
            )
          )}

          {!isTask && calendarEvent.link && (
            <div className='flex min-w-0 flex-col gap-1'>
              <span className='text-muted-foreground text-xs font-medium'>Link</span>
              <a
                href={calendarEvent.link}
                target='_blank'
                rel='noopener noreferrer'
                className='text-primary flex min-w-0 items-center gap-1 text-sm font-medium hover:underline'
              >
                <span className='truncate'>{calendarEvent.link}</span>
                <Icons.externalLink className='size-3.5 shrink-0' />
              </a>
            </div>
          )}

          {activity.description && (
            <p className='text-muted-foreground text-sm wrap-break-word whitespace-pre-line'>
              <WordsHighlighter value={activity.description} highlight={highlight} />
            </p>
          )}

          {activity.body && (
            <div className='min-w-0 overflow-x-auto'>
              <RichTextEditor
                mode='view'
                value={activity.body as unknown as Value}
                uploadKey={FILE_ATTACHMENT_MODULES.ACTIVITIES}
                referenceId={String(activity.code)}
              />
            </div>
          )}
        </div>
      </div>

      <AlertModal
        isOpen={deleteConfirm.isOpen}
        title='Delete Activity'
        description={`Are you sure you want to delete this activity${deleteConfirm.target?.title ? ` titled "${deleteConfirm.target.title}"` : ''}?`}
        onConfirm={handleConfirmDelete}
        onConfirmText='Delete'
        onCancel={deleteConfirm.close}
      />
    </div>
  )
}
