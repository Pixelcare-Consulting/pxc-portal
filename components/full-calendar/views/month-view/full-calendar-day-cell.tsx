'use client'

import { isToday, startOfDay, isSunday, isSameMonth } from 'date-fns'
import { motion } from 'motion/react'
import { useMemo, useCallback } from 'react'

import { cn } from '@/lib/utils'
import { Icons } from '@/components/icons'
import { transition } from '../../full-calendar-animation'
import { Button } from '@/components/ui/button'
import { FullCalendarEventBullet } from './full-calendar-event-bullet'
import { FullCalendarCell, FullCalendarEvent } from '@/types/full-calendar'
import { useMediaQuery } from 'usehooks-ts'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { getMonthCellEvents, isDayInRange } from '@/lib/full-calendar'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { useFullCalendarDnD } from '@/hooks/full-calendar/use-full-calendar-dnd'
import { DroppableArea } from '../../dnd/droppable-area'
import { FullCalendarMonthEventBadge } from './full-calendar-month-event-badge'
import { EventListDialog } from '../../dialog/events-list-dialog'

type FullCalendarDayCellProps = {
  cell: FullCalendarCell
  events: FullCalendarEvent[]
  eventPositions: Record<string, number>
}

const MAX_VISIBLE_EVENTS = 3

export function FullCalendarDayCell({ cell, events, eventPositions }: FullCalendarDayCellProps) {
  const { day, isCurrentMonth, date } = cell
  const { onEventCreate } = useFullCalendar()
  const { edgeResize, isDragging } = useFullCalendarDnD()

  //* every cell the dragged range covers lights up, a range crossing a week row lights both halves
  const isInEdgeResizeRange = !!edgeResize && isDayInRange(date, edgeResize.previewStart, edgeResize.previewEnd)

  //! a drag crosses every cell on its way, so hover reveals nothing until the pointer is free again
  const revealOnHoverClass = isDragging || edgeResize ? '' : 'group-hover/cell:opacity-100'

  //! initializeWithValue false, reading matchMedia on the first render breaks hydration
  const isMobile = useMediaQuery('(max-width: 768px)', { initializeWithValue: false })

  const { cellEvents, currentCellMonth } = useMemo(() => {
    const cellEvents = getMonthCellEvents(date, events, eventPositions)
    const currentCellMonth = startOfDay(new Date(date.getFullYear(), date.getMonth(), 1))
    return { cellEvents, currentCellMonth }
  }, [date, events, eventPositions])

  const renderEventAtPosition = useCallback(
    (position: number) => {
      const event = cellEvents.find((e) => e.position === position)
      if (!event) {
        return <motion.div key={`empty-${position}`} className='lg:flex-1' initial={false} animate={false} />
      }
      const showBullet = isSameMonth(new Date(event.startDate), currentCellMonth)

      return (
        <motion.div
          key={`event-${event.id}-${position}`}
          className='lg:flex-1'
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: position * 0.1, ...transition }}
        >
          {showBullet && <FullCalendarEventBullet className='lg:hidden' color={event.color} />}
          <FullCalendarMonthEventBadge className='hidden lg:flex' event={event} cellDate={startOfDay(date)} />
        </motion.div>
      )
    },
    [cellEvents, currentCellMonth, date]
  )

  const showMoreCount = cellEvents.length - MAX_VISIBLE_EVENTS

  const showMobileMore = isMobile && isCurrentMonth && showMoreCount > 0
  const showDesktopMore = !isMobile && isCurrentMonth && showMoreCount > 0

  const cellContent = useMemo(
    () => (
      <motion.div
        className={cn(
          'flex h-full flex-col gap-1 border-t border-l transition-colors lg:min-h-40',
          isSunday(date) && 'border-l-0',
          !isCurrentMonth && 'bg-muted-foreground/10',
          //! last, so the highlight wins over the out of month tint while an edge is being dragged
          isInEdgeResizeRange && 'bg-primary/10 ring-primary/30 ring-1 ring-inset'
        )}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={transition}
      >
        <DroppableArea date={date} className='group/cell h-full w-full py-2'>
          {/* //* the add button sits beside the day number, so a cell that already has events can still take one */}
          <div className='flex h-6 items-center justify-between px-1 lg:px-2'>
            <motion.span
              className={cn(
                'text-xs font-semibold',
                !isCurrentMonth && 'text-muted-foreground',
                isToday(date) && 'bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-full font-bold'
              )}
            >
              {day}
            </motion.span>

            {onEventCreate && cellEvents.length > 0 && (
              <TooltipWrapper label='Add event'>
                <Button
                  type='button'
                  variant='outline-primary'
                  className={cn('size-5 opacity-0 transition-opacity duration-200 focus-visible:opacity-100', revealOnHoverClass)}
                  onClick={(e) => {
                    //* the cell is a drop target, the click must not bubble into it
                    e.stopPropagation()
                    onEventCreate({ startDate: date })
                  }}
                >
                  <Icons.plus className='size-3.5' />
                </Button>
              </TooltipWrapper>
            )}
          </div>

          <motion.div className={cn('mt-1 flex h-fit gap-1 px-2 lg:h-23.5 lg:flex-col lg:gap-2 lg:px-0', !isCurrentMonth && 'opacity-60')}>
            {cellEvents.length === 0 && !isMobile && onEventCreate ? (
              <div className='flex h-full w-full items-center justify-center'>
                <Button
                  type='button'
                  variant='ghost'
                  className={cn('border opacity-0 transition-opacity duration-200', revealOnHoverClass)}
                  onClick={(e) => {
                    e.stopPropagation()
                    onEventCreate({ startDate: date })
                  }}
                >
                  <Icons.plus className='h-4 w-4' />
                  <span className='max-sm:hidden'>Add Event</span>
                </Button>
              </div>
            ) : (
              [0, 1, 2].map(renderEventAtPosition)
            )}
          </motion.div>

          {showMobileMore && (
            <div className='mx-2 flex items-end justify-end'>
              <span className='text-accent-foreground text-[0.6rem] font-semibold'>+{showMoreCount}</span>
            </div>
          )}

          {showDesktopMore && (
            <motion.div
              className={cn('text-muted-foreground my-2 h-4.5 px-1.5 text-end text-xs font-semibold', !isCurrentMonth && 'opacity-50')}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, ...transition }}
            >
              <EventListDialog date={date} events={cellEvents} />
            </motion.div>
          )}
        </DroppableArea>
      </motion.div>
    ),
    [date, day, isCurrentMonth, cellEvents, showMobileMore, showDesktopMore, showMoreCount, renderEventAtPosition, isMobile, onEventCreate, isInEdgeResizeRange, revealOnHoverClass] // prettier-ignore
  )

  if (isMobile && isCurrentMonth) {
    return (
      <EventListDialog date={date} events={cellEvents}>
        {cellContent}
      </EventListDialog>
    )
  }

  return cellContent
}
