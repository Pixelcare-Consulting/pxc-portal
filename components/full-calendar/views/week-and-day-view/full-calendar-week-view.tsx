import { addDays, format, isSameDay, parseISO, startOfWeek } from 'date-fns'
import { motion } from 'motion/react'
import { ScrollArea } from '@/components/ui/scroll-area'
import { fadeIn, staggerContainer, transition } from '../../full-calendar-animation'

import { FullCalendarWeekViewMultiDayEventsRow } from './full-calendar-week-view-multi-day-events-row'
import { FullCalendarRenderGroupedEvents } from './full-calendar-render-grouped-events'
import { FullCalendarTimeline } from './full-calendar-timeline'
import { FullCalendarEvent } from '@/types/full-calendar'
import { WEEK_STARTS_ON } from '@/constants/full-calendar'
import { useScrollPosition } from '@/hooks/full-calendar/use-scroll-position'
import { getDayEventLayouts } from '@/lib/full-calendar'
import { cn } from '@/lib/utils'
import { HOUR_HEIGHT_PX, MAX_WEEK_VIEW_LANES } from '@/constants/full-calendar'
import { DroppableArea } from '../../dnd/droppable-area'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'

type FullCalendarWeekViewProps = {
  singleDayEvents: FullCalendarEvent[]
  multiDayEvents: FullCalendarEvent[]
}

export function FullCalendarWeekView({ singleDayEvents, multiDayEvents }: FullCalendarWeekViewProps) {
  const { selectedDate, use24HourFormat, onEventCreate } = useFullCalendar()
  const scrollPosition = useScrollPosition()

  //! no create handler means an empty slot does nothing, so it must not light up on hover either
  const slotClass = cn('absolute inset-0 transition-colors', onEventCreate && 'hover:bg-secondary cursor-pointer')

  const weekStart = startOfWeek(selectedDate, { weekStartsOn: WEEK_STARTS_ON })
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const hours = Array.from({ length: 24 }, (_, i) => i)

  return (
    <motion.div className='flex h-full flex-col' initial='initial' animate='animate' exit='exit' variants={fadeIn} transition={transition}>
      <motion.div
        className='flex shrink-0 flex-col items-center justify-center border-b p-4 text-sm sm:hidden'
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={transition}
      >
        <p>Weekly view is not recommended on smaller devices.</p>
        <p>Please switch to a desktop device or use the daily view instead.</p>
      </motion.div>

      <motion.div className='min-h-0 flex-1 flex-col sm:flex' variants={staggerContainer}>
        <div className='shrink-0'>
          <FullCalendarWeekViewMultiDayEventsRow selectedDate={selectedDate} multiDayEvents={multiDayEvents} />

          {/* //* week header */}
          <motion.div
            className='relative z-20 flex border-b'
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={transition}
          >
            {/* //* time column header */}
            <div className='w-18'></div>
            <div className='grid flex-1 grid-cols-7 border-l'>
              {weekDays.map((day, index) => (
                <motion.span
                  key={day.toISOString()}
                  className='text-muted-foreground py-1 text-center text-xs font-medium sm:py-2'
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05, ...transition }}
                >
                  {/* //* mobile shows the day letter and number */}
                  <span className='block sm:hidden'>
                    {format(day, 'EEE').charAt(0)}
                    <span className='text-foreground block text-xs font-semibold'>{format(day, 'd')}</span>
                  </span>
                  {/* //* desktop shows the short day name */}
                  <span className='hidden sm:inline'>
                    {format(day, 'EE')} <span className='text-foreground ml-1 font-semibold'>{format(day, 'd')}</span>
                  </span>
                </motion.span>
              ))}
            </div>
          </motion.div>
        </div>

        <ScrollArea className='min-h-0 flex-1' scrollPosition={scrollPosition} type='always'>
          <div className='flex'>
            {/* //* hours column */}
            <motion.div className='relative w-18' variants={staggerContainer}>
              {hours.map((hour, index) => (
                <motion.div
                  key={hour}
                  className='relative'
                  style={{ height: `${HOUR_HEIGHT_PX}px` }}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.02, ...transition }}
                >
                  <div className='absolute -top-3 right-2 flex h-6 items-center'>
                    {index !== 0 && (
                      <span className='text-muted-foreground text-xs'>
                        {format(new Date().setHours(hour, 0, 0, 0), use24HourFormat ? 'HH:00' : 'h a')}
                      </span>
                    )}
                  </div>
                </motion.div>
              ))}
            </motion.div>

            {/* //* week grid */}
            <motion.div className='relative flex-1 border-l' variants={staggerContainer}>
              <div className='grid grid-cols-7 divide-x'>
                {weekDays.map((day, dayIndex) => {
                  const dayEvents = singleDayEvents.filter(
                    (event) => isSameDay(parseISO(event.startDate), day) || isSameDay(parseISO(event.endDate), day)
                  )
                  const dayLayout = getDayEventLayouts(dayEvents, MAX_WEEK_VIEW_LANES)

                  return (
                    <motion.div
                      key={day.toISOString()}
                      className='relative'
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: dayIndex * 0.1, ...transition }}
                    >
                      {hours.map((hour, index) => (
                        <motion.div
                          key={hour}
                          className='relative'
                          style={{ height: `${HOUR_HEIGHT_PX}px` }}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ delay: index * 0.01, ...transition }}
                        >
                          {index !== 0 && <div className='pointer-events-none absolute inset-x-0 top-0 border-b'></div>}

                          <DroppableArea date={day} hour={hour} minute={0} className='absolute inset-x-0 top-0 h-12'>
                            <div
                              className={slotClass}
                              role={onEventCreate ? 'button' : undefined}
                              tabIndex={-1}
                              onClick={() => onEventCreate?.({ startDate: day, startTime: { hour, minute: 0 } })}
                            />
                          </DroppableArea>

                          <div className='pointer-events-none absolute inset-x-0 top-1/2 border-b border-dashed'></div>

                          <DroppableArea date={day} hour={hour} minute={30} className='absolute inset-x-0 bottom-0 h-12'>
                            <div
                              className={slotClass}
                              role={onEventCreate ? 'button' : undefined}
                              tabIndex={-1}
                              onClick={() => onEventCreate?.({ startDate: day, startTime: { hour, minute: 30 } })}
                            />
                          </DroppableArea>
                        </motion.div>
                      ))}

                      <FullCalendarRenderGroupedEvents {...dayLayout} day={day} />
                    </motion.div>
                  )
                })}
              </div>

              <FullCalendarTimeline />
            </motion.div>
          </div>
        </ScrollArea>
      </motion.div>
    </motion.div>
  )
}
