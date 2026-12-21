'use client'

import RelationLink from '@/components/relation-link'
import { Badge } from '@/components/ui/badge'
import { toBadgeVariant } from '@/lib/color'
import { formatDate, titleCase } from '@/lib/utils'
import { CalendarEventWithInclude } from '@/actions/calendar-event'

type CalendarEventDetailsProps = {
  calendarEvent?: CalendarEventWithInclude
  canViewActivity: boolean
}

type DetailProps = { label: string; value: React.ReactNode }

function Detail({ label, value }: DetailProps) {
  return (
    <>
      <dt className='text-muted-foreground'>{label}</dt>
      {/* //* wraps instead of cutting off, so long names and links stay readable */}
      <dd className='min-w-0 wrap-anywhere'>{value}</dd>
    </>
  )
}

type CancelReasonProps = { calendarEvent: CalendarEventWithInclude }

//* why it was cancelled, who did it and when
function CancelReason({ calendarEvent }: CancelReasonProps) {
  const { cancelReason, cancelledByUser, cancelledAt } = calendarEvent

  return (
    <div className='flex flex-col gap-1 rounded-md border border-red-200 bg-red-50 p-3 text-sm dark:border-red-900/60 dark:bg-red-950/40'>
      <span className='font-medium text-red-600 dark:text-red-400'>Cancel Reason</span>
      <p className='font-semibold wrap-anywhere whitespace-pre-wrap'>{cancelReason}</p>
      <span className='text-muted-foreground text-xs'>
        by <span className='text-foreground font-semibold'>{cancelledByUser?.name ?? 'unknown'}</span>
        {cancelledAt && (
          <>
            , <span className='text-foreground font-semibold'>{formatDate(cancelledAt, 'MMM d, yyyy h:mm a')}</span>
          </>
        )}
      </span>
    </div>
  )
}

//* the activity that owns the event, or the event's own lead, participants and link
export default function CalendarEventDetails({ calendarEvent, canViewActivity }: CalendarEventDetailsProps) {
  if (!calendarEvent) return null

  const { activity, lead, participants, link, notes, isCancelled } = calendarEvent

  if (activity) {
    const isTask = activity.type === 'TASK'

    return (
      <div className='flex flex-col gap-3'>
        {isCancelled && <CancelReason calendarEvent={calendarEvent} />}

        <div className='flex flex-col gap-3 rounded-md border p-3'>
          <div className='flex items-center justify-between gap-2'>
            <span className='text-sm font-semibold'>{isTask ? 'Task' : 'Event'}</span>
            {canViewActivity && <RelationLink href={`/activities/${activity.code}/view`}>Open activity</RelationLink>}
          </div>

          <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm'>
            {activity.status && <Detail label='Status' value={titleCase(activity.status)} />}
            {isTask && <Detail label='Assignee' value={activity.assignee?.name ?? '-'} />}
            {isTask && activity.priority && (
              <Detail label='Priority' value={<Badge variant={toBadgeVariant(activity.priority.color)}>{activity.priority.name}</Badge>} />
            )}
            {activity.opportunity && (
              <Detail
                label='Opportunity'
                value={<RelationLink href={`/opportunities/${activity.opportunity.code}/view`}>{activity.opportunity.title}</RelationLink>}
              />
            )}
            {!activity.opportunity && lead && <Detail label='Lead' value={lead.name} />}
          </dl>
        </div>
      </div>
    )
  }

  const hasDetails = !!lead || participants.length > 0 || !!link
  const hasNotes = !!notes

  if (!hasDetails && !hasNotes) return isCancelled ? <CancelReason calendarEvent={calendarEvent} /> : null

  return (
    <div className='flex flex-col gap-3'>
      {isCancelled && <CancelReason calendarEvent={calendarEvent} />}

      <div className='flex flex-col gap-3 rounded-md border p-3'>
        {hasDetails && (
          <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm'>
            {lead && <Detail label='Lead' value={lead.name} />}
            {participants.length > 0 && <Detail label='Participants' value={participants.map(({ user }) => user.name).join(', ')} />}
            {link && (
              <Detail
                label='Link'
                value={
                  <a href={link} target='_blank' rel='noreferrer' className='text-primary underline-offset-4 hover:underline'>
                    {link}
                  </a>
                }
              />
            )}
          </dl>
        )}

        {/* //* a block of its own, notes run over several lines */}
        {hasNotes && (
          <div className='flex flex-col gap-1 text-sm'>
            <span className='text-muted-foreground'>Notes</span>
            <p className='wrap-anywhere whitespace-pre-wrap'>{notes}</p>
          </div>
        )}
      </div>
    </div>
  )
}
