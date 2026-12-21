'use client'

import { useDragOperation, useDroppable } from '@dnd-kit/react'

import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { Icons } from '@/components/icons'
import { getStageColumnClassNames } from '@/lib/kanban'
import { formatCount } from '@/lib/numbers'
import { cn } from '@/lib/utils'
import { KanbanStage } from '@/types/kanban'

type KanbanColumnProps = {
  stage: KanbanStage
  total: number
  loadedCount: number
  hasMore: boolean
  isLoadingMore: boolean
  blockedLabel: string | null
  emptyLabel: string
  onLoadMore: () => void
  children: React.ReactNode
}

//* one stage, it takes drops from other stages unless blocked
export default function KanbanColumn({
  stage,
  total,
  loadedCount,
  hasMore,
  isLoadingMore,
  blockedLabel,
  emptyLabel,
  onLoadMore,
  children
}: KanbanColumnProps) {
  const { ref, isDropTarget } = useDroppable({ id: stage.code })
  const { source } = useDragOperation()

  const classNames = getStageColumnClassNames(stage.color)

  //* only a card from another stage counts
  const isForeignDrag = !!source && source.data?.stageCode !== stage.code
  const isOver = isDropTarget && isForeignDrag
  const isBlocked = !!blockedLabel || !stage.isActive

  return (
    <div
      ref={ref}
      //* the badge classes go first, so the column's own layout wins over the badge's
      className={cn(
        classNames.wrap,
        'flex h-full w-72 shrink-0 flex-col items-stretch justify-start gap-0 overflow-visible rounded-xl border p-2 text-sm font-normal whitespace-normal transition-colors',
        isOver && !isBlocked && 'outline-3 -outline-offset-5 outline-black outline-dashed'
      )}
    >
      <div className='bg-background/80 text-foreground mb-2 rounded-lg border px-2.5 py-2 shadow-xs'>
        <div className='flex min-w-0 items-center gap-2'>
          <span className={cn(classNames.dot, 'size-2 shrink-0 rounded-full border-0 p-0')} />

          <TooltipWrapper label={stage.name}>
            <span className='min-w-0 truncate text-[13px] font-semibold'>{stage.name}</span>
          </TooltipWrapper>

          {stage.probability !== undefined && <span className='shrink-0 text-[10px]'>{stage.probability}%</span>}
          {!stage.isActive && <span className='text-muted-foreground shrink-0 text-[10px]'>(Inactive)</span>}

          {/* //* the pill compacts from 10K, the tooltip keeps the exact count */}
          <TooltipWrapper label={`${total.toLocaleString('en-US')} in this stage`}>
            <span className='bg-sidebar text-sidebar-foreground ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-medium'>
              {formatCount(total)}
            </span>
          </TooltipWrapper>
        </div>
      </div>

      {isOver && isBlocked && (
        <div className='bg-background/90 text-muted-foreground mb-2 flex items-center gap-1.5 rounded-md border border-dashed px-2 py-1.5 text-[11px]'>
          <Icons.ban className='size-3 shrink-0' />
          {blockedLabel ?? 'This stage is inactive'}
        </div>
      )}

      {/* //* pulled into the column's right padding, so the scrollbar sits in that gap and cards keep the header's width */}
      <ScrollArea className='-mr-2 min-h-0 flex-1' viewPortClassName='[&>div]:block!' type='hover'>
        <div className='flex flex-col gap-2 py-px pr-2'>
          {children}

          {total === 0 && (
            //* takes the column's text color, so it reads on a soft or solid column
            <div className='rounded-lg border border-dashed border-current/30 py-6 text-center text-[11px] opacity-80'>{emptyLabel}</div>
          )}

          {hasMore ? (
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='bg-background/70 text-foreground h-7 text-[11px]'
              disabled={isLoadingMore}
              onClick={onLoadMore}
            >
              {isLoadingMore && <Icons.spinner className='size-3 animate-spin' />}
              Show more ({formatCount(loadedCount)} of {formatCount(total)})
            </Button>
          ) : (
            total > 0 && <div className='py-1 text-center text-[10px] opacity-80'>All {formatCount(total)} shown</div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
