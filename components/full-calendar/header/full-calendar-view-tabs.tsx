import { memo } from 'react'

import { motion, AnimatePresence } from 'motion/react'

import { Icons } from '@/components/icons'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TooltipWrapper } from '@/components/tooltip-wrapper'

import { cn } from '@/lib/utils'
import { FullCalendarViewMode } from '@/types/full-calendar'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'

//* widest range first, down to the narrowest, agenda last as the list view
const TABS = [
  {
    name: 'Year',
    value: 'year',
    icon: () => <Icons.grid2x2 className='h-4 w-4' />
  },
  {
    name: 'Month',
    value: 'month',
    icon: () => <Icons.grid3x3 className='h-4 w-4' />
  },
  {
    name: 'Week',
    value: 'week',
    icon: () => <Icons.columns className='h-4 w-4' />
  },
  {
    name: 'Day',
    value: 'day',
    icon: () => <Icons.list className='h-4 w-4' />
  },
  {
    name: 'Agenda',
    value: 'agenda',
    icon: () => <Icons.calendarRange className='h-4 w-4' />
  }
]

function FullCalendarViewTabsComponent() {
  const { view, views, setView } = useFullCalendar()

  //* only the views the caller allowed
  const tabs = TABS.filter((tab) => views.includes(tab.value as FullCalendarViewMode))

  if (tabs.length < 2) return null

  return (
    <Tabs value={view} onValueChange={(value) => setView(value as FullCalendarViewMode)} className='w-full gap-4 sm:w-auto'>
      <TabsList className='h-auto w-full gap-2 rounded-xl p-1'>
        {tabs.map(({ icon: Icon, name, value }) => {
          const isActive = view === value

          return (
            <TooltipWrapper key={value} label={name}>
              <motion.div
                layout
                className={cn('flex h-8 items-center justify-center overflow-hidden rounded-md', isActive ? 'flex-1' : 'flex-none')}
                onClick={() => setView(value as FullCalendarViewMode)}
                initial={false}
                animate={{
                  width: isActive ? 120 : 32
                }}
                transition={{
                  type: 'tween',
                  stiffness: 400,
                  damping: 25
                }}
              >
                <TabsTrigger value={value} asChild>
                  <motion.div
                    className='flex h-8 w-full cursor-pointer items-center justify-center'
                    animate={{ filter: 'blur(0px)' }}
                    exit={{ filter: 'blur(2px)' }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                  >
                    <Icon />
                    <AnimatePresence initial={false}>
                      {isActive && (
                        <motion.span
                          className='font-medium'
                          initial={{ opacity: 0, scaleX: 0.8 }}
                          animate={{ opacity: 1, scaleX: 1 }}
                          transition={{ duration: 0.25, ease: 'easeOut' }}
                          style={{ originX: 0 }}
                        >
                          {name}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.div>
                </TabsTrigger>
              </motion.div>
            </TooltipWrapper>
          )
        })}
      </TabsList>
    </Tabs>
  )
}

export const FullCalendarViewTabs = memo(FullCalendarViewTabsComponent)
