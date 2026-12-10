import { formatDate } from 'date-fns'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo } from 'react'

import { Icons } from '@/components/icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonHover, transition } from '../full-calendar-animation'

import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { FullCalendarViewMode, FullCalendarEvent } from '@/types/full-calendar'
import { getEventsCount, navigateDate, rangeText } from '@/lib/full-calendar'

type FullCalendarDateNavigatorProps = {
  view: FullCalendarViewMode
  events: FullCalendarEvent[]
}

const MotionButton = motion.create(Button)
const MotionBadge = motion.create(Badge)

export function FullCalendarDateNavigator({ view, events }: FullCalendarDateNavigatorProps) {
  const { selectedDate, setSelectedDate } = useFullCalendar()

  const month = formatDate(selectedDate, 'MMMM')
  const year = selectedDate.getFullYear()

  const eventCount = useMemo(() => getEventsCount(events, selectedDate, view), [events, selectedDate, view])

  const handlePrevious = () => setSelectedDate(navigateDate(selectedDate, view, 'previous'))
  const handleNext = () => setSelectedDate(navigateDate(selectedDate, view, 'next'))

  return (
    <div className='space-y-0.5'>
      <div className='flex items-center gap-2'>
        <motion.span
          className='text-lg font-semibold'
          initial={{ x: -20, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={transition}
        >
          {month} {year}
        </motion.span>
        <AnimatePresence mode='wait'>
          <MotionBadge
            key={eventCount}
            variant='secondary'
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={transition}
          >
            {eventCount} events
          </MotionBadge>
        </AnimatePresence>
      </div>

      <div className='flex items-center gap-2'>
        <MotionButton
          variant='outline'
          size='icon'
          className='h-6 w-6'
          onClick={handlePrevious}
          variants={buttonHover}
          whileHover='hover'
          whileTap='tap'
        >
          <Icons.left className='h-4 w-4' />
        </MotionButton>

        <motion.p className='text-muted-foreground text-sm' initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transition}>
          {rangeText(view, selectedDate)}
        </motion.p>

        <MotionButton
          variant='outline'
          size='icon'
          className='h-6 w-6'
          onClick={handleNext}
          variants={buttonHover}
          whileHover='hover'
          whileTap='tap'
        >
          <Icons.right className='h-4 w-4' />
        </MotionButton>
      </div>
    </div>
  )
}
