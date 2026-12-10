'use client'

import { Skeleton } from '@/components/ui/skeleton'
import { getEventBulletClassName } from '@/lib/full-calendar-color'

export type FullCalendarLegend = { label: string; color?: string | null }

type FullCalendarLegendsProps = {
  items: FullCalendarLegend[]
  isLoading?: boolean
}

export function FullCalendarLegends({ items, isLoading }: FullCalendarLegendsProps) {
  if (isLoading) {
    return (
      <div className='flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1.5 lg:justify-start'>
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className='h-4 w-20' />
        ))}
      </div>
    )
  }

  if (!items.length) return null

  return (
    <div className='flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1.5 lg:justify-start'>
      {items.map((item) => (
        <div key={item.label} className='flex items-center gap-1.5'>
          <span className={getEventBulletClassName(item.color)} />
          <span className='text-muted-foreground text-xs'>{item.label}</span>
        </div>
      ))}
    </div>
  )
}
