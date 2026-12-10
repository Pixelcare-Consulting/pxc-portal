import { FullCalendarHeaderSkeleton } from './full-calendar-header-skeleton'
import { FullCalendarMonthViewSkeleton } from './full-calendar-month-view-skeleton'

//* mirrors the real calendar wrapper so the swap does not shift the layout
export function FullCalendarSkeleton() {
  return (
    <div className='bg-card flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-xl border'>
      <FullCalendarHeaderSkeleton />

      <div className='min-h-0 flex-1 overflow-hidden'>
        <FullCalendarMonthViewSkeleton />
      </div>
    </div>
  )
}
