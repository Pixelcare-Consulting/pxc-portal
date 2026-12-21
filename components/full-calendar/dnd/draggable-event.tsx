import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'
import { FullCalendarEvent } from '@/types/full-calendar'
import { useFullCalendarDnD } from '@/hooks/full-calendar/use-full-calendar-dnd'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'

type DraggableEventProps = {
  event: FullCalendarEvent
  children: ReactNode
  className?: string
}

export function DraggableEvent({ event, children, className }: DraggableEventProps) {
  const { startDrag, endDrag, isDragging, draggedEvent } = useFullCalendarDnD()
  const { onEventDrop } = useFullCalendar()

  const isCurrentlyDragged = isDragging && draggedEvent?.id === event.id

  //! a deleted or locked event is read only, dragging it would write to a row it cannot change
  //! no drop handler means nothing can be saved, so it must not look draggable either
  const isDraggable = !event.isDeleted && !event.isLocked && !event.isCancelled && !!onEventDrop

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
  }

  return (
    <motion.div
      //! the dragging cursor comes last, tailwind merge keeps the last class in the cursor group
      //! the child button sets its own cursor, so important is what makes this win while dragging
      className={cn(
        className,
        isDraggable ? 'cursor-grab' : 'cursor-default',
        isCurrentlyDragged && 'cursor-grabbing! opacity-50 **:cursor-grabbing!'
      )}
      draggable={isDraggable}
      onClick={(e: React.MouseEvent<HTMLDivElement>) => handleClick(e)}
      onDragStart={(e) => {
        if (!isDraggable) return

        const dragEvent = e as DragEvent
        dragEvent.dataTransfer!.setData('text/plain', event.id.toString())

        //! the browser draws the drag cursor from this, css cursor is ignored mid drag
        dragEvent.dataTransfer!.effectAllowed = 'move'

        startDrag(event)
      }}
      onDragEnd={() => {
        endDrag()
      }}
    >
      {children}
    </motion.div>
  )
}
