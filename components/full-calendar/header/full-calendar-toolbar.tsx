'use client'

import { cn } from '@/lib/utils'

type FullCalendarToolbarProps = React.HTMLAttributes<HTMLDivElement>

//* the row under the header, the host decides what goes in it
export function FullCalendarToolbar({ className, children, ...props }: FullCalendarToolbarProps) {
  return (
    <div
      className={cn('flex shrink-0 flex-col justify-between gap-1.5 border-b px-4 py-2 lg:flex-row lg:items-center', className)}
      {...props}
    >
      {children}
    </div>
  )
}
