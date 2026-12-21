'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'nextjs-toploader/app'
import { useDraggable } from '@dnd-kit/react'

import { cn } from '@/lib/utils'

type KanbanCardProps = {
  id: string
  stageCode: string
  href: string | null //* null for a deleted record, its view page won't open
  canDrag: boolean
  isDeleted?: boolean
  children: React.ReactNode
}

//* a card that drags to another stage, a click opens the record
export default function KanbanCard({ id, stageCode, href, canDrag, isDeleted, children }: KanbanCardProps) {
  const router = useRouter()

  const { ref, isDragging } = useDraggable({ id, data: { stageCode }, disabled: !canDrag })

  //! a drag ends with a click on some browsers, so a drag never opens the record
  const wasDraggedRef = useRef(false)

  const handleClick = () => {
    if (wasDraggedRef.current) {
      wasDraggedRef.current = false
      return
    }

    if (href) router.push(href)
  }

  //* cleared right after the drop, so the next real click still opens the record
  useEffect(() => {
    if (isDragging) {
      wasDraggedRef.current = true
      return
    }

    const timer = setTimeout(() => (wasDraggedRef.current = false), 0)
    return () => clearTimeout(timer)
  }, [isDragging])

  return (
    <div
      ref={ref}
      role={href ? 'link' : undefined}
      tabIndex={href ? 0 : undefined}
      onClick={handleClick}
      onKeyDown={(event) => event.key === 'Enter' && href && router.push(href)}
      className={cn(
        'bg-card text-card-foreground rounded-lg border p-2.5 shadow-xs transition-shadow',
        href && 'hover:shadow-md',
        canDrag ? 'cursor-grab active:cursor-grabbing' : href ? 'cursor-pointer' : 'cursor-default',
        isDeleted && 'bg-muted/60 shadow-none',
        isDragging && 'opacity-60 shadow-lg'
      )}
    >
      {children}
    </div>
  )
}
