'use client'

import { DragDropProvider } from '@dnd-kit/react'

import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import KanbanCard from './kanban-card'
import KanbanColumn from './kanban-column'
import { KanbanColumn as KanbanColumnData, KanbanStage } from '@/types/kanban'

type KanbanBoardItem = { id: string; stageCode: string; deletedAt?: Date | string | null }

type KanbanBoardProps<T extends KanbanBoardItem> = {
  columns: KanbanColumnData<T>[]
  isLoading: boolean
  loadingStageCode: string | null
  emptyLabel: string
  onLoadMore: (stageCode: string) => void
  renderCard: (item: T, stage: KanbanStage) => React.ReactNode
  getHref: (item: T) => string
  canDrag: (item: T) => boolean
  getDropBlockedLabel: (stage: KanbanStage) => string | null
  onDrop: (item: T, toStage: KanbanStage) => void
}

//* stage columns side by side, a drop on another stage hands off to onDrop
export default function KanbanBoard<T extends KanbanBoardItem>({
  columns,
  isLoading,
  loadingStageCode,
  emptyLabel,
  onLoadMore,
  renderCard,
  getHref,
  canDrag,
  getDropBlockedLabel,
  onDrop
}: KanbanBoardProps<T>) {
  const handleDragEnd = ({ operation, canceled }: any) => {
    const { source, target } = operation
    if (canceled || !source || !target) return

    const toStage = columns.find((column) => column.stage.code === target.id)?.stage
    const item = columns.flatMap((column) => column.items).find((card) => card.id === source.id)

    //* same stage, blocked or inactive stages never take a drop
    if (!toStage || !item || item.stageCode === toStage.code) return
    if (!toStage.isActive || getDropBlockedLabel(toStage)) return

    onDrop(item, toStage)
  }

  if (isLoading && columns.length === 0) {
    return (
      <div className='flex h-full gap-3 overflow-hidden'>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className='h-full w-72 shrink-0 rounded-xl' />
        ))}
      </div>
    )
  }

  if (columns.length === 0) {
    return <div className='text-muted-foreground flex h-full items-center justify-center text-sm'>No stages to show</div>
  }

  return (
    <DragDropProvider onDragEnd={handleDragEnd}>
      {/* //! radix wraps the content in a table div, which ignores the height, so columns would not stretch */}
      <ScrollArea className='h-full min-h-0 w-full' viewPortClassName='[&>div]:block! [&>div]:h-full' type='auto'>
        <div className='flex h-full w-max items-stretch gap-3 pb-3'>
          {columns.map(({ stage, total, items, nextCursor }) => (
            <KanbanColumn
              key={stage.code}
              stage={stage}
              total={total}
              loadedCount={items.length}
              hasMore={!!nextCursor}
              isLoadingMore={loadingStageCode === stage.code}
              blockedLabel={getDropBlockedLabel(stage)}
              emptyLabel={emptyLabel}
              onLoadMore={() => onLoadMore(stage.code)}
            >
              {items.map((item) => (
                //* a deleted card only restores, it neither drags nor opens
                <KanbanCard
                  key={item.id}
                  id={item.id}
                  stageCode={item.stageCode}
                  href={item.deletedAt ? null : getHref(item)}
                  canDrag={!item.deletedAt && canDrag(item)}
                  isDeleted={!!item.deletedAt}
                >
                  {renderCard(item, stage)}
                </KanbanCard>
              ))}
            </KanbanColumn>
          ))}
        </div>
      </ScrollArea>
    </DragDropProvider>
  )
}
