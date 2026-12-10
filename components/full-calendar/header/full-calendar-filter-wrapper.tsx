'use client'

import { useMediaQuery } from 'usehooks-ts'

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'

type FullCalendarFilterWrapperProps = {
  children?: React.ReactNode
}

//* keeps the search and the filters side by side, below 1024px they move into a sheet
export function FullCalendarFilterWrapper({ children }: FullCalendarFilterWrapperProps) {
  //! initializeWithValue false, reading matchMedia on the first render breaks hydration
  const isSmallScreen = useMediaQuery('(max-width: 1024px)', { initializeWithValue: false })

  if (!children) return null

  if (isSmallScreen) {
    return (
      <Sheet modal={false}>
        <SheetTrigger asChild>
          <Button variant='outline' className='w-full'>
            <Icons.listFilter /> Filter
          </Button>
        </SheetTrigger>

        <SheetContent className='flex h-full flex-col'>
          <SheetHeader>
            <SheetTitle>Filter Events</SheetTitle>
            <SheetDescription>Narrow down the events shown on the calendar</SheetDescription>
          </SheetHeader>

          <ScrollArea className='min-h-0 flex-1 p-4' type='auto'>
            <div className='flex flex-col gap-2'>{children}</div>
          </ScrollArea>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <div className='flex flex-col justify-center gap-1.5 *:w-full md:justify-start lg:flex-row lg:flex-wrap lg:items-center lg:*:w-auto'>
      {children}
    </div>
  )
}
