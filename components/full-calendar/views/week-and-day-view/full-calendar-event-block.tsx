import type { HTMLAttributes } from 'react'
import { differenceInMinutes, parseISO } from 'date-fns'

import { cn } from '@/lib/utils'
import { Icons } from '@/components/icons'
import { FullCalendarEvent } from '@/types/full-calendar'
import { formatTime } from '@/lib/full-calendar'
import { ResizableEvent } from '../../dnd/resizable-event'
import { DraggableEvent } from '../../dnd/draggable-event'
import { EventDetailsTrigger } from '../../dialog/event-details-dialog'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { getEventBlockClassName, getEventBulletClassName } from '@/lib/full-calendar-color'

type FullCalendarEventBlockProps = HTMLAttributes<HTMLDivElement> & {
  event: FullCalendarEvent
}

export function FullCalendarEventBlock({ event, className }: FullCalendarEventBlockProps) {
  const { badgeVariant, use24HourFormat, renderSlots } = useFullCalendar()

  const start = parseISO(event.startDate)
  const end = parseISO(event.endDate)
  const durationInMinutes = differenceInMinutes(end, start)

  const shortBlockClass = durationInMinutes < 35 && 'justify-center py-0'

  //! blocks cascade over each other once a day gets busy, so each needs its own edge
  //* the shadow is what the eye catches, a soft fill is too pale for a border on its own
  const shadowClass = 'shadow-sm hover:shadow-md'

  //! the height lives on the resizable wrapper, the block fills it so a drag resizes what you see
  //* the dot variant keeps the block neutral and colors only the dot
  const calendarWeekEventCardClasses =
    badgeVariant === 'dot'
      ? cn(
          'bg-card text-foreground hover:bg-accent flex h-full w-full flex-col items-start gap-0.5 truncate rounded-md border px-2 py-1.5 text-xs',
          shadowClass,
          shortBlockClass,
          className
        )
      : //* border-card punches the seam through to the surface, so two blocks never share an edge
        getEventBlockClassName(event.color, cn('border-card h-full select-none', shadowClass, shortBlockClass, className), event.isDeleted)

  return (
    <ResizableEvent event={event}>
      <DraggableEvent event={event} className='h-full'>
        <EventDetailsTrigger event={event}>
          <button type='button' className={calendarWeekEventCardClasses}>
            {renderSlots.renderEventBlock?.(event) ?? (
              <>
                <div className='flex items-center gap-1.5 truncate'>
                  {badgeVariant === 'dot' && <span aria-hidden='true' className={getEventBulletClassName(event.color)} />}

                  {event.isLocked && <Icons.lock aria-label='Locked' className='size-3 shrink-0' />}

                  {/* //! on the text, not the block, the block is already a dialog trigger and two radix slots collide */}
                  <TooltipWrapper label={event.title}>
                    <p className='truncate font-semibold'>{event.title}</p>
                  </TooltipWrapper>
                </div>

                {event.isAllDay
                  ? durationInMinutes > 25 && <p>All day</p>
                  : durationInMinutes > 25 && (
                      <p>
                        {formatTime(start, use24HourFormat)} - {formatTime(end, use24HourFormat)}
                      </p>
                    )}
              </>
            )}
          </button>
        </EventDetailsTrigger>
      </DraggableEvent>
    </ResizableEvent>
  )
}
