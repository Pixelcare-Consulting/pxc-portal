'use client'

import { useState, type ReactNode } from 'react'
import { format, parseISO } from 'date-fns'

import Modal from '@/components/modal'
import { ScrollArea } from '@/components/ui/scroll-area'
import EmptyState from '@/components/empty-state'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { cn } from '@/lib/utils'
import { Icons } from '@/components/icons'
import { formatTime } from '@/lib/full-calendar'
import { CANCELLED_EVENT_CLASS, getEventBulletClassName, getEventCellClassName } from '@/lib/full-calendar-color'
import { FullCalendarEvent } from '@/types/full-calendar'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { EventDetailsTrigger } from './event-details-dialog'

type EventListDialogProps = {
  date: Date
  events: FullCalendarEvent[]
  maxVisibleEvents?: number
  children?: ReactNode
}

export function EventListDialog({ date, events, maxVisibleEvents = 3, children }: EventListDialogProps) {
  const { use24HourFormat, badgeVariant } = useFullCalendar()

  const [isOpen, setIsOpen] = useState(false)

  const hiddenEventsCount = Math.max(events.length - maxVisibleEvents, 0)

  //* the day cell renders this without children, so it owns the "+n more" trigger
  const defaultTrigger = (
    <span className='cursor-pointer'>
      <span className='sm:hidden'>+{hiddenEventsCount}</span>
      <span className='hover:bg-accent my-1 hidden rounded-xl border px-2 py-0.5 transition-colors sm:inline'>
        {hiddenEventsCount}
        <span className='mx-1'>more...</span>
      </span>
    </span>
  )

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      size='sm'
      title={format(date, 'EEEE, MMMM d, yyyy')}
      description={`${events.length} ${events.length === 1 ? 'event' : 'events'}`}
      trigger={children ?? defaultTrigger}
    >
      {/* //! grid child, without min-w-0 a long title widens it past the dialog */}
      <ScrollArea className='min-w-0' viewPortClassName='max-h-[60vh] [&>div]:block!' type='auto'>
        <div className='flex flex-col gap-2 px-1 py-1'>
          {events.length === 0 && <EmptyState title='No events' description='Nothing is scheduled for this day.' />}

          {/* //* the shared details dialog stacks over this one */}
          {events.map((event) => (
            <EventDetailsTrigger key={event.id} event={event}>
              <button
                type='button'
                className={cn(
                  'w-full cursor-pointer rounded-md border p-2 text-left transition-colors',
                  badgeVariant === 'colored'
                    ? getEventCellClassName(event.color, 'hover:brightness-95', event.isDeleted, event.isCancelled)
                    : cn(
                        'hover:bg-accent',
                        event.isCancelled && CANCELLED_EVENT_CLASS,
                        event.isDeleted && 'decoration-destructive line-through decoration-2 opacity-60'
                      )
                )}
              >
                <div className='flex w-full items-center gap-2'>
                  {badgeVariant === 'dot' && (
                    <span
                      aria-hidden='true'
                      className={getEventBulletClassName(event.color, undefined, event.isDeleted, event.isCancelled)}
                    />
                  )}

                  {event.isLocked && <Icons.lock aria-label='Locked' className='size-3.5 shrink-0' />}

                  {/* //! on the text, not the row, the row is already a dialog trigger and two radix slots collide */}
                  <TooltipWrapper label={event.title}>
                    <span className='min-w-0 flex-1 truncate font-medium'>{event.title}</span>
                  </TooltipWrapper>

                  <span className='shrink-0 text-xs'>
                    {event.isAllDay ? 'All day' : formatTime(parseISO(event.startDate), use24HourFormat)}
                  </span>
                </div>
              </button>
            </EventDetailsTrigger>
          ))}
        </div>
      </ScrollArea>
    </Modal>
  )
}
