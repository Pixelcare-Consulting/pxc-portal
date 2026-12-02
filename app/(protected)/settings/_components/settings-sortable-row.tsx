'use client'

import { useSortable } from '@dnd-kit/react/sortable'

import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { cn } from '@/lib/utils'

type SettingsSortableRowProps = {
  //* stable across a drag, unlike the row index
  id: string
  //* position in the list, dnd-kit sorts on this
  index: number
  //* keeps a row inside its own list
  group: string
  isDisabled?: boolean
  //* card look, plain rows otherwise
  isCard?: boolean
  onRemove: () => void
  children: React.ReactNode
}

//* grip handle and remove button for a sortable list row
export default function SettingsSortableRow({ id, index, group, isDisabled, isCard, onRemove, children }: SettingsSortableRowProps) {
  const { ref, handleRef, isDragging } = useSortable({ id, index, group, type: group, accept: group, disabled: isDisabled })

  const content = (
    <>
      {!isDisabled && (
        <button
          ref={handleRef}
          type='button'
          aria-label='Drag to reorder'
          className={cn(
            'text-muted-foreground hover:text-foreground shrink-0 cursor-grab active:cursor-grabbing',
            isCard ? 'mt-0.5' : 'mt-2'
          )}
        >
          <Icons.gripVertical className='size-4' />
        </button>
      )}

      <div className='min-w-0 flex-1'>{children}</div>

      {!isDisabled && (
        <div className={cn('flex shrink-0 items-center gap-1', !isCard && 'mt-0.5')}>
          <TooltipWrapper label='Remove'>
            <Button type='button' variant='ghost' size='icon-sm' onClick={onRemove}>
              <Icons.trash className='text-destructive size-4' />
            </Button>
          </TooltipWrapper>
        </div>
      )}
    </>
  )

  if (isCard) {
    return (
      <Card
        ref={ref}
        className={cn(
          'flex flex-row items-start gap-3 border p-4 shadow-sm ring-0 transition-colors',
          isDragging && 'opacity-60 shadow-md'
        )}
      >
        {content}
      </Card>
    )
  }

  return (
    <div ref={ref} className={cn('bg-card flex items-start gap-2 transition-colors', isDragging && 'opacity-60')}>
      {content}
    </div>
  )
}
