'use client'

import { motion } from 'motion/react'

import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import { isBannerEvent } from '@/lib/full-calendar'
import { fadeIn, transition } from './full-calendar-animation'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { FullCalendarMonthView } from './views/month-view/full-calendar-month-view'
import { FullCalendarWeekView } from './views/week-and-day-view/full-calendar-week-view'
import { FullCalendarDayView } from './views/week-and-day-view/full-calendar-day-view'
import { FullCalendarYearView } from './views/year-view/full-calendar-year-view'
import { FullCalendarAgendaView } from './views/agenda-view/full-calendar-agenda-view'

export function FullCalendarBody() {
  const { view, events, isLoading, params } = useFullCalendar()

  const singleDayEvents = events.filter((event) => !isBannerEvent(event))
  const multiDayEvents = events.filter(isBannerEvent)

  //! day and week size their own ScrollArea by flex, so they need a definite height and must not grow
  //* month and year grow past the frame and let this ScrollArea do the scrolling
  const isSelfScrolling = view === 'day' || view === 'week' || view === 'agenda'

  //* the scrollbar is 2.5 wide and sits over the content, the viewport padding keeps clear of it

  //! the window is part of the key, so paging to the next month cross fades the same way a view switch does
  const contentKey = `${view}-${params.start.getTime()}`

  return (
    <ScrollArea className='relative min-h-0 w-full flex-1' viewPortClassName='px-2.5' type='auto'>
      {/* //* a quiet hairline while a refetch is in flight, the grid underneath stays put */}
      {isLoading && (
        <motion.div
          className='bg-primary/60 absolute inset-x-0 top-0 z-30 h-0.5 origin-left'
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
      )}

      {/* //! no AnimatePresence, going back to a window reuses a key that is still exiting and motion deadlocks */}
      {/* //* the key swap remounts and fades the new view straight in, nothing waits on an exit */}
      <motion.div
        key={contentKey}
        className={cn(isSelfScrolling ? 'h-full' : 'min-h-full')}
        initial='initial'
        animate='animate'
        variants={fadeIn}
        transition={transition}
      >
        {view === 'month' && <FullCalendarMonthView singleDayEvents={singleDayEvents} multiDayEvents={multiDayEvents} />}
        {view === 'week' && <FullCalendarWeekView singleDayEvents={singleDayEvents} multiDayEvents={multiDayEvents} />}
        {view === 'day' && <FullCalendarDayView singleDayEvents={singleDayEvents} multiDayEvents={multiDayEvents} />}
        {view === 'year' && <FullCalendarYearView singleDayEvents={singleDayEvents} multiDayEvents={multiDayEvents} />}
        {/* //* no fade of its own, the wrapper above already carries one and two would double up */}
        {view === 'agenda' && <FullCalendarAgendaView />}
      </motion.div>
    </ScrollArea>
  )
}
