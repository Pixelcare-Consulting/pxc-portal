import { Skeleton } from '@/components/ui/skeleton'

//! fixed counts, a random count renders differently on the server and breaks hydration
//* length 11 does not divide into the 7 columns, so the rows do not line up into stripes
const PLACEHOLDER_EVENT_COUNTS = [1, 0, 2, 1, 0, 3, 0, 2, 1, 0, 1]

export function FullCalendarMonthViewSkeleton() {
  return (
    <div className='flex h-full flex-col'>
      <div className='grid grid-cols-7 border-b py-2'>
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className='flex justify-center'>
            <Skeleton className='h-6 w-12' />
          </div>
        ))}
      </div>

      <div className='grid flex-1 grid-cols-7 grid-rows-6'>
        {Array.from({ length: 42 }).map((_, i) => (
          <div key={i} className='border-r border-b p-1'>
            <Skeleton className='mb-1 h-6 w-6 rounded-full' />
            <div className='mt-1 space-y-1'>
              {Array.from({ length: PLACEHOLDER_EVENT_COUNTS[i % PLACEHOLDER_EVENT_COUNTS.length] }).map((_, j) => (
                <Skeleton key={j} className='h-5 w-full' />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
