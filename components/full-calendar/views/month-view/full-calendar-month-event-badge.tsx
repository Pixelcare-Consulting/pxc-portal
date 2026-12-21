import { endOfDay, isSameDay, parseISO, startOfDay } from 'date-fns'
import { cn } from '@/lib/utils'
import { Icons } from '@/components/icons'
import { getEventBadgeClassName } from '@/lib/full-calendar-color'

import { formatTime } from '@/lib/full-calendar'
import { FullCalendarEvent } from '@/types/full-calendar'
import { DraggableEvent } from '../../dnd/draggable-event'
import { EdgeResizeHandle } from '../../dnd/edge-resize-handle'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { EventDetailsTrigger } from '../../dialog/event-details-dialog'
import { FullCalendarEventBullet } from './full-calendar-event-bullet'

//* a multi day badge is one bar across cells, so the joins lose their rounding and border
const MULTI_DAY_POSITION_CLASSES = {
  first: 'relative z-10 mr-0 rounded-r-none border-r-0 [&>span]:mr-2.5',
  middle: 'relative z-10 mx-0 w-[calc(100%_+_1px)] rounded-none border-x-0',
  last: 'ml-0 rounded-l-none border-l-0',
  none: ''
} as const

type FullCalendarMonthEventBadgeProps = {
  event: FullCalendarEvent
  cellDate: Date
  eventCurrentDay?: number
  eventTotalDays?: number
  className?: string
  position?: 'first' | 'middle' | 'last' | 'none'
}

export function FullCalendarMonthEventBadge({
  event,
  cellDate,
  eventCurrentDay,
  eventTotalDays,
  className,
  position: propPosition
}: FullCalendarMonthEventBadgeProps) {
  const { badgeVariant, use24HourFormat, renderSlots, onEventResize } = useFullCalendar()

  const itemStart = startOfDay(parseISO(event.startDate))
  const itemEnd = endOfDay(parseISO(event.endDate))

  if (cellDate < itemStart || cellDate > itemEnd) return null

  let position: 'first' | 'middle' | 'last' | 'none' | undefined

  if (propPosition) {
    position = propPosition
  } else if (eventCurrentDay && eventTotalDays) {
    position = 'none'
  } else if (isSameDay(itemStart, itemEnd)) {
    position = 'none'
  } else if (isSameDay(cellDate, itemStart)) {
    position = 'first'
  } else if (isSameDay(cellDate, itemEnd)) {
    position = 'last'
  } else {
    position = 'middle'
  }

  const renderBadgeText = ['first', 'none'].includes(position)
  const renderBadgeTime = ['last', 'none'].includes(position) && !event.isAllDay

  //* the dot variant keeps the badge neutral and colors only the bullet
  const eventBadgeClasses =
    badgeVariant === 'dot'
      ? cn('bg-card text-foreground flex h-6.5 w-full items-center justify-between gap-1.5 truncate rounded-md border px-2 text-xs', MULTI_DAY_POSITION_CLASSES[position || 'none'], className) // prettier-ignore
      : getEventBadgeClassName(
          event.color,
          cn('select-none', event.isDeleted || event.isLocked || event.isCancelled ? 'cursor-default' : 'cursor-grab', MULTI_DAY_POSITION_CLASSES[position || 'none'], className), // prettier-ignore
          event.isDeleted,
          event.isCancelled
        )

  const marginClass = {
    first: 'ml-1 mr-0',
    middle: 'mx-0',
    last: 'ml-0 mr-1',
    none: 'mx-1'
  }[position || 'none']

  //! the day view banner shows one column, there is nowhere to drag an edge to
  //! no resize handler means nothing can be saved, so the grips stay off
  const isEdgeResizable =
    !event.isDeleted && !event.isLocked && !event.isCancelled && !eventCurrentDay && !eventTotalDays && !!onEventResize

  //* a grip only where the bar actually terminates, a middle segment gets neither
  const hasStartHandle = isEdgeResizable && ['first', 'none'].includes(position)
  const hasEndHandle = isEdgeResizable && ['last', 'none'].includes(position)

  return (
    <DraggableEvent event={event} className={cn('group/badge relative', marginClass)}>
      <EventDetailsTrigger event={event}>
        <button type='button' className={eventBadgeClasses}>
          {renderSlots.renderEventBadge?.(event) ?? (
            <>
              <div className='flex items-center gap-1.5 truncate'>
                {!['middle', 'last'].includes(position) && badgeVariant === 'dot' && <FullCalendarEventBullet color={event.color} />}

                {renderBadgeText && event.isLocked && <Icons.lock aria-label='Locked' className='size-3 shrink-0' />}

                {renderBadgeText && (
                  <TooltipWrapper label={event.title}>
                    <p className='flex-1 truncate font-semibold'>
                      {eventCurrentDay && (
                        <span className='text-xs'>
                          Day {eventCurrentDay} of {eventTotalDays} •{' '}
                        </span>
                      )}
                      {event.title}
                    </p>
                  </TooltipWrapper>
                )}
              </div>

              <div className='hidden sm:block'>
                {renderBadgeTime && <span>{formatTime(new Date(event.startDate), use24HourFormat)}</span>}
              </div>
            </>
          )}
        </button>
      </EventDetailsTrigger>

      {hasStartHandle && <EdgeResizeHandle event={event} edge='start' />}
      {hasEndHandle && <EdgeResizeHandle event={event} edge='end' />}
    </DraggableEvent>
  )
}
