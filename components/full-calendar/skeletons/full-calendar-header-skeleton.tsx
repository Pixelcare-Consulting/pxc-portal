import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'

export function FullCalendarHeaderSkeleton() {
  return (
    <div className='flex shrink-0 flex-col gap-3 border-b px-4 py-2'>
      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-2'>
          <Skeleton className='h-8 w-8' />
          <Skeleton className='h-8 w-32' />
        </div>

        <div className='flex items-center gap-2'>
          <Skeleton className='h-8 w-24' />
          <div className='flex gap-1'>
            <Skeleton className='h-8 w-8' />
            <Skeleton className='h-8 w-8' />
            <Skeleton className='h-8 w-8' />
          </div>
          <Skeleton className='h-8 w-24' />
          <Skeleton className='h-8 w-8' />
        </div>
      </div>

      <Separator className='-mx-4 w-auto' />

      {/* //* the legend row */}
      <div className='flex flex-wrap items-center gap-x-4 gap-y-1.5'>
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className='h-4 w-20' />
        ))}
      </div>
    </div>
  )
}
