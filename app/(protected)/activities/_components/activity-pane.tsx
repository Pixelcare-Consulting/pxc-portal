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
import CancelReasonModal from '@/components/cancel-reason-modal'
import { logger } from '@/lib/logger'
import {
  cancelActivityClient,
  completeActivityClient,
  deleteActivityClient,
  reopenActivityClient,
  restoreActivityClient
} from '@/actions/activity'
import type { ActivityWithInclude } from '@/actions/activity'
import type { CancelReasonForm } from '@/schema/common'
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

type StatusResponse = { data?: { error: boolean; message: string } } | undefined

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
  const canComplete = !!CanView({
    subject: PERMISSIONS_CODES.ACTIVITIES,
    action: PERMISSIONS_ALLOWED_ACTIONS.COMPLETE,
    isReturnBoolean: true
  })
  const canReopen = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.REOPEN, isReturnBoolean: true })
  const canCancel = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.CANCEL, isReturnBoolean: true })

  const completeAction = useAction(completeActivityClient)
  const cancelAction = useAction(cancelActivityClient)
  const reopenAction = useAction(reopenActivityClient)
  const deleteAction = useAction(deleteActivityClient)
  const restoreAction = useAction(restoreActivityClient)

  const deleteConfirm = useConfirmAction<{ code: number; title: string }>()
  const cancelConfirm = useConfirmAction<{ code: number; title: string }>()
  const reopenConfirm = useConfirmAction<{ code: number; title: string }>()

  const runStatusChange = (request: Promise<StatusResponse>, loading: string) => {
    toast.promise(request, {
      loading,
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to update the activity!', unExpectedError: true }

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

  const handleComplete = () => {
    if (!activity) return
    runStatusChange(completeAction.executeAsync({ code: activity.code }), 'Marking task as done...')
  }

  const handleConfirmCancel = async ({ reason }: CancelReasonForm) => {
    if (!cancelConfirm.target) return

    try {
      const result = (await cancelAction.executeAsync({ code: cancelConfirm.target.code, reason }))?.data

      if (!result) throw new Error('Failed to cancel the activity!')

      //! keep the dialog open on an error so the reason is not lost, unless it changed in another tab
      if (result.error) {
        toast.error(result.message)

        if (result.status === 409) {
          cancelConfirm.close()
          onChanged()
        }

        return
      }

      toast.success(result.message)
      cancelConfirm.close()
      onChanged()
    } catch (err) {
      logger.error(err, '[CANCEL_ACTIVITY_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  }

  const handleConfirmReopen = () => {
    if (!reopenConfirm.target) return

    const { code } = reopenConfirm.target
    reopenConfirm.close()

    runStatusChange(reopenAction.executeAsync({ code }), 'Reopening...')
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
  const isCancelled = calendarEvent.isCancelled
  const canMarkDone = isOpenTask && !isDeleted && canComplete && (canAssign || activity.assigneeCode === currentUserCode)
  //* the action alone decides, no assignee rule
  const isCancelShown = canCancel && !isDeleted && (isTask ? isOpenTask : !isCancelled)
  const isReopenShown = canReopen && !isDeleted && (isTask ? !isOpenTask : isCancelled)
  const statusTarget = { code: activity.code, title: activity.title }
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
            {canMarkDone && (
              <TooltipWrapper label='Mark as done'>
                <Button type='button' size='sm' onClick={handleComplete} disabled={completeAction.isExecuting}>
                  <Icons.check /> <span className='hidden @min-[900px]:inline'>Mark as done</span>
                </Button>
              </TooltipWrapper>
            )}

            {!isDeleted && !isCancelled && (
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
                  {isReopenShown && (
                    <DropdownMenuItem onClick={() => reopenConfirm.open(statusTarget)}>
                      <Icons.restore /> Reopen
                    </DropdownMenuItem>
                  )}

                  {isCancelShown && (
                    <DropdownMenuItem onClick={() => cancelConfirm.open(statusTarget)}>
                      <Icons.ban /> {isTask ? 'Cancel task' : 'Cancel event'}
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
            <>
              <Badge variant={toBadgeVariant(calendarEvent.type.color)}>{calendarEvent.type.name}</Badge>
              {isCancelled && <Badge variant='red'>Cancelled</Badge>}
            </>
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
          {isCancelled && (
            <div className='flex min-w-0 flex-col gap-1 rounded-md border border-red-200 bg-red-50 p-3 dark:border-red-900/60 dark:bg-red-950/40'>
              <span className='text-xs font-medium text-red-600 dark:text-red-400'>Cancel Reason</span>
              <p className='text-sm font-semibold wrap-break-word whitespace-pre-line'>{calendarEvent.cancelReason}</p>
              <span className='text-muted-foreground text-xs'>
                by <span className='text-foreground font-semibold'>{calendarEvent.cancelledByUser?.name ?? 'unknown'}</span>
                {calendarEvent.cancelledAt && (
                  <>
                    ,{' '}
                    <span className='text-foreground font-semibold'>
                      <RelativeDate value={calendarEvent.cancelledAt} />
                    </span>
                  </>
                )}
              </span>
            </div>
          )}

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

      <CancelReasonModal
        isOpen={cancelConfirm.isOpen}
        title={isTask ? 'Cancel Task' : 'Cancel Event'}
        description={cancelConfirm.target?.title ? `Say why "${cancelConfirm.target.title}" is being cancelled.` : undefined}
        isExecuting={cancelAction.isExecuting}
        onConfirm={handleConfirmCancel}
        onClose={cancelConfirm.close}
      />

      <AlertModal
        isOpen={reopenConfirm.isOpen}
        title={isTask ? 'Reopen Task' : 'Reopen Event'}
        description={`Reopen "${reopenConfirm.target?.title ?? ''}"?${isCancelled ? ' Its cancel reason will be cleared.' : ''}`}
        onConfirm={handleConfirmReopen}
        onConfirmText='Reopen'
        onCancel={reopenConfirm.close}
      />
    </div>
  )
}
