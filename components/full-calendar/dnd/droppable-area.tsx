import { type ReactNode } from 'react'

import { CALENDAR_DATE_ATTRIBUTE } from '@/constants/full-calendar'
import { useFullCalendarDnD } from '@/hooks/full-calendar/use-full-calendar-dnd'

type DroppableAreaProps = {
  date: Date
  hour?: number
  minute?: number
  children: ReactNode
  className?: string
}

export function DroppableArea({ date, hour, minute, children, className }: DroppableAreaProps) {
  const { handleEventDrop, isDragging } = useFullCalendarDnD()

  return (
    <div
      role='gridcell'
      aria-label='Droppable area'
      tabIndex={-1}
      //* an edge resize hit tests the pointer against this
      {...{ [CALENDAR_DATE_ATTRIBUTE]: date.toISOString() }}
      className={`${className || ''} ${isDragging ? 'drop-target' : ''}`}
      onDragOver={(e) => {
        //* allow the drop
        e.preventDefault()

        //! move, not the browser's default copy, otherwise the cursor shows a plus badge
        e.dataTransfer.dropEffect = 'move'

        e.currentTarget.classList.add('bg-primary/10')
      }}
      onDragLeave={(e) => {
        e.currentTarget.classList.remove('bg-primary/10')
      }}
      onDrop={(e) => {
        e.preventDefault()
        e.currentTarget.classList.remove('bg-primary/10')
        handleEventDrop(date, hour, minute)
      }}
    >
      {children}
    </div>
  )
}
