import { format, isWithinInterval, parseISO } from 'date-fns'
import { useEffect, useRef } from 'react'

import { Icons } from '@/components/icons'
import { ScrollArea } from '@/components/ui/scroll-area'

import { DayPicker } from '@/components/ui/day-picker'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { FullCalendarEvent } from '@/types/full-calendar'
import { DroppableArea } from '../../dnd/droppable-area'
import { FullCalendarRenderGroupedEvents } from './full-calendar-render-grouped-events'
import { useScrollPosition } from '@/hooks/full-calendar/use-scroll-position'
import { getDayEventLayouts } from '@/lib/full-calendar'
import { cn } from '@/lib/utils'
import { HOUR_HEIGHT_PX, MAX_DAY_VIEW_LANES } from '@/constants/full-calendar'
import { FullCalendarDayViewMultiDayEventsRow } from './full-calendar-day-view-multi-day-events-row'
import { FullCalendarTimeline } from './full-calendar-timeline'

type FullCalendarDayViewProps = {
  singleDayEvents: FullCalendarEvent[]
  multiDayEvents: FullCalendarEvent[]
}

export function FullCalendarDayView({ singleDayEvents, multiDayEvents }: FullCalendarDayViewProps) {
  const { selectedDate, setSelectedDate, use24HourFormat, onEventCreate } = useFullCalendar()

  //! no create handler means an empty slot does nothing, so it must not light up on hover either
  const slotClass = cn('absolute inset-0 transition-colors', onEventCreate && 'hover:bg-secondary cursor-pointer')
  const scrollPosition = useScrollPosition()
  const scrollAreaRef = useRef<HTMLDivElement>(null)

  const hours = Array.from({ length: 24 }, (_, i) => i)

  useEffect(() => {
    const handleDragOver = (e: DragEvent) => {
      if (!scrollAreaRef.current) return

      const scrollArea = scrollAreaRef.current
      const rect = scrollArea.getBoundingClientRect()
      const scrollSpeed = 15

      const scrollContainer = scrollArea.querySelector('[data-radix-scroll-area-viewport]') || scrollArea

      if (e.clientY < rect.top + 60) {
        scrollContainer.scrollTop -= scrollSpeed
      }

      if (e.clientY > rect.bottom - 60) {
        scrollContainer.scrollTop += scrollSpeed
      }
    }

    document.addEventListener('dragover', handleDragOver)
    return () => {
      document.removeEventListener('dragover', handleDragOver)
    }
  }, [])

  const getCurrentEvents = (events: FullCalendarEvent[]) => {
    const now = new Date()

    return (
      events.filter((event) =>
        isWithinInterval(now, {
          start: parseISO(event.startDate),
          end: parseISO(event.endDate)
        })
      ) || []
    )
  }

  const currentEvents = getCurrentEvents(singleDayEvents)

  const dayEvents = singleDayEvents.filter((event) => {
    const eventDate = parseISO(event.startDate)
    return (
      eventDate.getDate() === selectedDate.getDate() &&
      eventDate.getMonth() === selectedDate.getMonth() &&
      eventDate.getFullYear() === selectedDate.getFullYear()
    )
  })

  const dayLayout = getDayEventLayouts(dayEvents, MAX_DAY_VIEW_LANES)

  return (
    <div className='flex h-full min-h-0'>
      <div className='flex min-h-0 flex-1 flex-col'>
        <div className='shrink-0'>
          <FullCalendarDayViewMultiDayEventsRow selectedDate={selectedDate} multiDayEvents={multiDayEvents} />

          {/* //* day header */}
          <div className='relative z-20 flex border-b'>
            <div className='w-18'></div>
            <span className='text-muted-foreground flex-1 border-l py-2 text-center text-xs font-medium'>
              {format(selectedDate, 'EE')} <span className='text-foreground font-semibold'>{format(selectedDate, 'd')}</span>
            </span>
          </div>
        </div>
        <ScrollArea className='min-h-0 flex-1' type='always' ref={scrollAreaRef} scrollPosition={scrollPosition}>
          <div className='flex'>
            {/* //* hours column */}
            <div className='relative w-18'>
              {hours.map((hour, index) => (
                <div key={hour} className='relative' style={{ height: `${HOUR_HEIGHT_PX}px` }}>
                  <div className='absolute -top-3 right-2 flex h-6 items-center'>
                    {index !== 0 && (
                      <span className='text-muted-foreground text-xs'>
                        {format(new Date().setHours(hour, 0, 0, 0), use24HourFormat ? 'HH:00' : 'h a')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* //* day grid */}
            <div className='relative flex-1 border-l'>
              <div className='relative'>
                {hours.map((hour, index) => (
                  <div key={hour} className='relative' style={{ height: `${HOUR_HEIGHT_PX}px` }}>
                    {index !== 0 && <div className='pointer-events-none absolute inset-x-0 top-0 border-b'></div>}

                    <DroppableArea date={selectedDate} hour={hour} minute={0} className='absolute inset-x-0 top-0 h-12'>
                      <div
                        className={slotClass}
                        role={onEventCreate ? 'button' : undefined}
                        tabIndex={-1}
                        onClick={() => onEventCreate?.({ startDate: selectedDate, startTime: { hour, minute: 0 } })}
                      />
                    </DroppableArea>

                    <div className='pointer-events-none absolute inset-x-0 top-1/2 border-b border-dashed'></div>

                    <DroppableArea date={selectedDate} hour={hour} minute={30} className='absolute inset-x-0 bottom-0 h-12'>
                      <div
                        className={slotClass}
                        role={onEventCreate ? 'button' : undefined}
                        tabIndex={-1}
                        onClick={() => onEventCreate?.({ startDate: selectedDate, startTime: { hour, minute: 30 } })}
                      />
                    </DroppableArea>
                  </div>
                ))}

                <FullCalendarRenderGroupedEvents {...dayLayout} day={selectedDate} />
              </div>

              <FullCalendarTimeline />
            </div>
          </div>
        </ScrollArea>
      </div>

      <div className='hidden w-72 shrink-0 flex-col divide-y overflow-y-auto border-l md:flex'>
        <DayPicker
          className='mx-auto w-fit'
          mode='single'
          selected={selectedDate}
          onSelect={(date) => date && setSelectedDate(date)}
          initialFocus
        />

        <div className='flex min-h-0 flex-1 flex-col space-y-3'>
          {currentEvents.length > 0 ? (
            <div className='flex items-start gap-2 px-4 pt-4'>
              <span className='relative mt-1.25 flex size-2.5'>
                <span className='absolute inline-flex size-full animate-ping rounded-full bg-green-400 opacity-75'></span>
                <span className='relative inline-flex size-2.5 rounded-full bg-green-600'></span>
              </span>

              <p className='text-foreground text-sm font-semibold'>Happening now</p>
            </div>
          ) : (
            <p className='text-muted-foreground p-4 text-center text-sm italic'>Nothing scheduled at the moment</p>
          )}

          {currentEvents.length > 0 && (
            <ScrollArea className='min-h-0 flex-1 px-4' type='always'>
              <div className='space-y-6 pb-4'>
                {currentEvents.map((event) => {
                  return (
                    <div key={event.id} className='space-y-1.5'>
                      <p className='line-clamp-2 text-sm font-semibold'>{event.title}</p>

                      <div className='flex items-center gap-1.5'>
                        <Icons.calendar className='text-muted-foreground size-4' />
                        <span className='text-muted-foreground text-sm'>{format(new Date(event.startDate), 'MMM d, yyyy')}</span>
                      </div>

                      <div className='flex items-center gap-1.5'>
                        <Icons.clock className='text-muted-foreground size-4' />
                        <span className='text-muted-foreground text-sm'>
                          {format(parseISO(event.startDate), use24HourFormat ? 'HH:mm' : 'hh:mm a')} -
                          {format(parseISO(event.endDate), use24HourFormat ? 'HH:mm' : 'hh:mm a')}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </ScrollArea>
          )}
        </div>
      </div>
    </div>
  )
}
