'use client'

import { motion } from 'motion/react'

import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { slideFromLeft, slideFromRight, transition } from '../full-calendar-animation'

import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { FullCalendarTodayButton } from './full-calendar-today-button'
import { FullCalendarViewTabs } from './full-calendar-view-tabs'
import { FullCalendarSettings } from '../full-calendar-settings'
import { FullCalendarDateNavigator } from './full-calendar-date-navigator'

type FullCalendarHeaderProps = {
  //* the host fills this, refresh, show deleted and export all need something only it can provide
  actions?: React.ReactNode
  //* the host fills this too, only it knows the event types and their colors
  legends?: React.ReactNode
  isHideSettings?: boolean
}

export function FullCalendarHeader({ actions, legends, isHideSettings }: FullCalendarHeaderProps) {
  const { view, events, onEventCreate } = useFullCalendar()

  return (
    <div className='flex shrink-0 flex-col gap-3 border-b p-4'>
      <div className='flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4'>
        <motion.div
          className='flex w-full flex-wrap items-center justify-center gap-3 lg:w-auto lg:justify-start'
          variants={slideFromLeft}
          initial='initial'
          animate='animate'
          transition={transition}
        >
          <FullCalendarTodayButton />
          <FullCalendarDateNavigator view={view} events={events} />
        </motion.div>

        {/* //* wraps as whole groups, a group only splits when wider than the screen */}
        <motion.div
          className='flex w-full flex-wrap items-center justify-center gap-2 lg:ml-auto lg:w-auto lg:justify-end lg:gap-1.5'
          variants={slideFromRight}
          initial='initial'
          animate='animate'
          transition={transition}
        >
          {/* //* no create handler means the host disallowed it, the button goes rather than sitting there dead */}
          {onEventCreate && (
            <div className='flex shrink-0 items-center'>
              <Button onClick={() => onEventCreate({ startDate: new Date() })}>
                <Icons.plus className='h-4 w-4' />
                Add Event
              </Button>
            </div>
          )}

          <div className='options flex flex-wrap items-center justify-center gap-2'>
            <FullCalendarViewTabs />
          </div>

          {actions && <div className='flex max-w-full flex-wrap items-center justify-center gap-2'>{actions}</div>}

          {!isHideSettings && <FullCalendarSettings />}
        </motion.div>
      </div>

      {/* //* own row under both clusters, so it keeps the full width on every breakpoint */}
      {legends && (
        <motion.div
          className='flex w-full flex-col gap-3'
          variants={slideFromLeft}
          initial='initial'
          animate='animate'
          transition={transition}
        >
          {/* //* negative margins pull the divider out to the header's edges */}
          <Separator className='-mx-4 w-auto' />
          {legends}
        </motion.div>
      )}
    </div>
  )
}
