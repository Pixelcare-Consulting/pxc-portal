import { motion } from 'motion/react'
import { useMemo } from 'react'

import { staggerContainer, transition } from '../../full-calendar-animation'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { FullCalendarEvent } from '@/types/full-calendar'
import { FullCalendarDayCell } from './full-calendar-day-cell'
import { calculateMonthEventPositions, getCalendarCells } from '@/lib/full-calendar'
import { WEEK_DAYS } from '@/constants/full-calendar'

type FullCalendarMonthViewProps = {
  singleDayEvents: FullCalendarEvent[]
  multiDayEvents: FullCalendarEvent[]
}

export function FullCalendarMonthView({ singleDayEvents, multiDayEvents }: FullCalendarMonthViewProps) {
  const { selectedDate } = useFullCalendar()

  const allEvents = [...multiDayEvents, ...singleDayEvents]

  const cells = useMemo(() => getCalendarCells(selectedDate), [selectedDate])

  const eventPositions = useMemo(
    () => calculateMonthEventPositions(multiDayEvents, singleDayEvents, selectedDate),
    [multiDayEvents, singleDayEvents, selectedDate]
  )

  return (
    <motion.div initial='initial' animate='animate' variants={staggerContainer}>
      <div className='grid grid-cols-7'>
        {WEEK_DAYS.map((day, index) => (
          <motion.div
            key={day}
            className='flex items-center justify-center py-2'
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05, ...transition }}
          >
            <span className='text-muted-foreground text-xs font-medium'>{day}</span>
          </motion.div>
        ))}
      </div>

      <div className='grid grid-cols-7 overflow-hidden'>
        {cells.map((cell) => (
          <FullCalendarDayCell key={cell.date.toISOString()} cell={cell} events={allEvents} eventPositions={eventPositions} />
        ))}
      </div>
    </motion.div>
  )
}
