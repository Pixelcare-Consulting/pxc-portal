import { motion } from 'motion/react'
import { endOfDay, getYear, isSameDay, isSameMonth, startOfDay } from 'date-fns'

import { cn } from '@/lib/utils'
import { staggerContainer, transition } from '../../full-calendar-animation'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { getCalendarCells, isEventInRange } from '@/lib/full-calendar'
import { MAX_YEAR_VIEW_DOTS, WEEK_DAYS_SHORT } from '@/constants/full-calendar'
import { EventListDialog } from '../../dialog/events-list-dialog'
import { FullCalendarEvent } from '@/types/full-calendar'
import { FullCalendarEventBullet } from '../month-view/full-calendar-event-bullet'

type FullCalendarYearViewProps = {
  singleDayEvents: FullCalendarEvent[]
  multiDayEvents: FullCalendarEvent[]
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function FullCalendarYearView({ singleDayEvents, multiDayEvents }: FullCalendarYearViewProps) {
  const { selectedDate, setSelectedDate } = useFullCalendar()
  const currentYear = getYear(selectedDate)
  const allEvents = [...multiDayEvents, ...singleDayEvents]

  return (
    <div className='flex flex-col p-4 sm:p-6'>
      {/* //* year grid */}
      <motion.div
        initial='initial'
        animate='animate'
        variants={staggerContainer}
        className='grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
      >
        {MONTHS.map((month, monthIndex) => {
          const monthDate = new Date(currentYear, monthIndex, 1)
          const cells = getCalendarCells(monthDate)

          return (
            <motion.div
              key={month}
              className='border-border flex flex-col overflow-hidden rounded-lg border shadow-sm'
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: monthIndex * 0.05, ...transition }}
              aria-label={`${month} ${currentYear} calendar`}
            >
              {/* //* month header */}
              <button
                type='button'
                className='hover:bg-primary/20 w-full cursor-pointer appearance-none border-none bg-transparent px-3 py-2 text-center text-sm font-semibold transition-colors sm:text-base'
                onClick={() => setSelectedDate(new Date(currentYear, monthIndex, 1))}
                aria-label={`Select ${month}`}
              >
                {month}
              </button>

              <div className='text-muted-foreground grid grid-cols-7 py-2 text-center text-xs font-medium'>
                {WEEK_DAYS_SHORT.map((day) => (
                  <div key={day} className='p-1'>
                    {day}
                  </div>
                ))}
              </div>

              <div className='grid grow grid-cols-7 gap-0.5 p-1.5 text-xs'>
                {cells.map((cell) => {
                  const isCurrentMonth = isSameMonth(cell.date, monthDate)
                  const isToday = isSameDay(cell.date, new Date())
                  //! overlap, matching on the start date alone dots only the first day of a multi day event
                  const dayEvents = allEvents.filter((event) => isEventInRange(event, startOfDay(cell.date), endOfDay(cell.date)))
                  const hasEvents = dayEvents.length > 0

                  return (
                    <div
                      key={cell.date.toISOString()}
                      className={cn(
                        'relative flex min-h-8 flex-col items-center justify-start p-1',
                        !isCurrentMonth && 'text-muted-foreground/40',
                        hasEvents && isCurrentMonth ? 'hover:bg-accent/20 cursor-pointer hover:rounded-md' : 'cursor-default'
                      )}
                    >
                      {isCurrentMonth && hasEvents ? (
                        <EventListDialog date={cell.date} events={dayEvents}>
                          <div className='flex h-full w-full flex-col items-center justify-start gap-0.5'>
                            <span
                              className={cn(
                                'flex size-5 items-center justify-center font-medium',
                                isToday && 'bg-primary text-primary-foreground rounded-full'
                              )}
                            >
                              {cell.day}
                            </span>
                            <div className='flex items-center justify-center gap-0.5'>
                              {dayEvents.length <= MAX_YEAR_VIEW_DOTS ? (
                                dayEvents
                                  .slice(0, MAX_YEAR_VIEW_DOTS)
                                  .map((event) => <FullCalendarEventBullet key={event.id} color={event.color} className='size-1.5' />)
                              ) : (
                                <div className='flex flex-col items-center justify-center'>
                                  <FullCalendarEventBullet color={dayEvents[0].color} className='size-1.5' />
                                  <span className='text-[0.6rem]'>+{dayEvents.length - 1}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </EventListDialog>
                      ) : (
                        <div className='flex h-full w-full flex-col items-center justify-start'>
                          <span className={cn('flex size-5 items-center justify-center font-medium')}>{cell.day}</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </motion.div>
          )
        })}
      </motion.div>
    </div>
  )
}
