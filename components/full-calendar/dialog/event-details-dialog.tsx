'use client'

import { useEffect, type ReactElement } from 'react'
import { format, isEqual, isSameDay, parseISO } from 'date-fns'
import { Slot } from 'radix-ui'

import Modal from '@/components/modal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Icons } from '@/components/icons'
import { cn } from '@/lib/utils'
import { toBadgeVariant } from '@/lib/color'
import { formatTime } from '@/lib/full-calendar'
import { getEventBulletClassName } from '@/lib/full-calendar-color'
import { CALENDAR_DATE_FORMAT } from '@/constants/full-calendar'
import { FullCalendarEvent } from '@/types/full-calendar'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'

type EventDetailsTriggerProps = {
  event: FullCalendarEvent
  children: ReactElement
}

//* every badge, block and row opens the one shared dialog
export function EventDetailsTrigger({ event, children }: EventDetailsTriggerProps) {
  const { permissions, openEventDetails } = useFullCalendar()

  //! without view rights the trigger stays plain markup, nothing to open
  if (!permissions.canView) return <>{children}</>

  return <Slot.Root onClick={() => openEventDetails(event.id)}>{children}</Slot.Root>
}

//! rendered once, the url's event code decides what it shows
export function EventDetailsDialog() {
  const {
    events,
    isLoading,
    detailsEventCode,
    closeEventDetails,
    use24HourFormat,
    permissions,
    renderSlots,
    onEventSelect,
    onEventDelete,
    onEventRestore,
    onEventCancel,
    onEventReopen
  } = useFullCalendar()

  const event = detailsEventCode === null ? undefined : events.find((item) => item.id === detailsEventCode)

  //* a code the loaded window lacks clears itself
  useEffect(() => {
    if (detailsEventCode !== null && !isLoading && !event) closeEventDetails()
  }, [detailsEventCode, isLoading, event, closeEventDetails])

  if (!permissions.canView || !event) return null

  const start = parseISO(event.startDate)
  const end = parseISO(event.endDate)

  //* an all day event has no clock to show, and a single day one says its date once
  //* same start and end shows one time
  const rangeText = event.isAllDay
    ? isSameDay(start, end)
      ? format(start, CALENDAR_DATE_FORMAT)
      : `${format(start, CALENDAR_DATE_FORMAT)} - ${format(end, CALENDAR_DATE_FORMAT)}`
    : isEqual(start, end)
      ? `${format(start, CALENDAR_DATE_FORMAT)} · ${formatTime(start, use24HourFormat)}`
      : isSameDay(start, end)
        ? `${format(start, CALENDAR_DATE_FORMAT)} · ${formatTime(start, use24HourFormat)} - ${formatTime(end, use24HourFormat)}`
        : `${format(start, CALENDAR_DATE_FORMAT)} ${formatTime(start, use24HourFormat)} - ${format(end, CALENDAR_DATE_FORMAT)} ${formatTime(end, use24HourFormat)}` // prettier-ignore

  //! no close here, the host's open form call clears the event key in the same write
  const handleEdit = () => onEventSelect?.(event)

  const handleDelete = () => {
    closeEventDetails()
    onEventDelete?.(event)
  }

  const handleRestore = () => {
    closeEventDetails()
    onEventRestore?.(event)
  }

  const handleCancel = () => {
    closeEventDetails()
    onEventCancel?.(event)
  }

  const handleReopen = () => {
    closeEventDetails()
    onEventReopen?.(event)
  }

  //! a deleted event can only be restored, a locked one cannot change at all
  //! a cancelled one can be reopened or deleted, not edited
  const isEditable = !event.isDeleted && !event.isLocked
  const hasEdit = !!onEventSelect && isEditable && !event.isCancelled
  const hasDelete = !!onEventDelete && isEditable
  const hasRestore = !!onEventRestore && !!event.isDeleted && !event.isLocked
  const hasCancel = !!onEventCancel && isEditable && !event.isCancelled
  const hasReopen = !!onEventReopen && isEditable && !!event.isCancelled

  return (
    <Modal
      isOpen
      onOpenChange={(isOpen) => !isOpen && closeEventDetails()}
      size='md'
      title='Event Details'
      footer={
        (hasEdit || hasDelete || hasRestore || hasCancel || hasReopen || event.isLocked) && (
          <>
            {event.isLocked && (
              <span className='text-muted-foreground mr-auto flex items-center gap-1.5 text-sm'>
                <Icons.lock className='size-3.5' /> Managed by its activity
              </span>
            )}

            {hasEdit && (
              <Button type='button' variant='outline-primary' onClick={handleEdit}>
                <Icons.pencil /> Edit
              </Button>
            )}

            {hasCancel && (
              <Button type='button' variant='outline' onClick={handleCancel}>
                <Icons.ban /> Cancel event
              </Button>
            )}

            {hasReopen && (
              <Button type='button' variant='outline-primary' onClick={handleReopen}>
                <Icons.restore /> Reopen
              </Button>
            )}

            {hasDelete && (
              <Button type='button' variant='destructive' onClick={handleDelete}>
                <Icons.trash /> Delete
              </Button>
            )}

            {hasRestore && (
              <Button type='button' variant='outline-primary' onClick={handleRestore}>
                <Icons.restore /> Restore
              </Button>
            )}
          </>
        )
      }
    >
      {/* //! min-w-0, the dialog is a grid and a long word would widen its column past the dialog */}
      <ScrollArea className='min-w-0' viewPortClassName='max-h-[60vh] [&>div]:block!' type='auto'>
        <div className='flex flex-col gap-4'>
          {renderSlots.renderEventDetails?.(event) ?? (
            <div className='flex flex-col gap-4 px-1'>
              <div className='flex items-start gap-2'>
                <span aria-hidden='true' className={getEventBulletClassName(event.color, 'mt-1.5', event.isDeleted, event.isCancelled)} />

                <div className='flex min-w-0 flex-1 flex-col gap-1'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <p
                      className={cn(
                        'font-semibold wrap-anywhere',
                        event.isCancelled && 'line-through decoration-2',
                        event.isDeleted && 'decoration-destructive line-through decoration-2'
                      )}
                    >
                      {event.title}
                    </p>

                    {/* //* the type the color came from, a deleted event drains to grey with the rest */}
                    {event.typeName && <Badge variant={toBadgeVariant(event.isDeleted ? null : event.color)}>{event.typeName}</Badge>}
                  </div>

                  <div className='text-muted-foreground flex flex-wrap items-center gap-1.5 text-sm'>
                    <Icons.clock className='size-3.5 shrink-0' />
                    <span>{rangeText}</span>
                    {event.isAllDay && <Badge variant='secondary'>All day</Badge>}
                  </div>
                </div>

                {event.isCancelled && <Badge variant='red'>Cancelled</Badge>}
                {event.isDeleted && <Badge variant='destructive'>Deleted</Badge>}
              </div>

              {event.description && <p className='text-muted-foreground text-sm wrap-anywhere whitespace-pre-wrap'>{event.description}</p>}
            </div>
          )}

          {renderSlots.renderEventDetailsFooter?.(event)}
        </div>
      </ScrollArea>
    </Modal>
  )
}
