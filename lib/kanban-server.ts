import { KANBAN_PAGE_SIZE } from '@/constants/kanban'
import { KanbanBoardParams } from '@/schema/kanban'
import { KanbanCursor, KanbanPage, KanbanStage } from '@/types/kanban'

type StageRow = { code: string; name: string; color: string | null; isActive: boolean; deletedAt: Date | null; probability?: number; status?: string }

//* latest stage move first, id breaks ties so pages never repeat or skip
export const KANBAN_ORDER_BY = [{ stageChangedAt: 'desc' as const }, { id: 'desc' as const }]

//* one extra row says whether another page exists
export const KANBAN_TAKE = KANBAN_PAGE_SIZE + 1

//* rows after the cursor in the board's order
export function getKanbanCursorWhere(cursor: KanbanCursor) {
  const stageChangedAt = new Date(cursor.stageChangedAt)
  return { OR: [{ stageChangedAt: { lt: stageChangedAt } }, { stageChangedAt, id: { lt: cursor.id } }] }
}

//* drops the extra row and keeps where the next page starts
export function toKanbanPage<T extends { id: string; stageChangedAt: Date }>(rows: T[]): KanbanPage<T> {
  const hasMore = rows.length > KANBAN_PAGE_SIZE
  const items = hasMore ? rows.slice(0, KANBAN_PAGE_SIZE) : rows
  const last = items[items.length - 1]

  return { items, nextCursor: hasMore && last ? { stageChangedAt: last.stageChangedAt.toISOString(), id: last.id } : null }
}

//* active stages in order, then any other stage that still holds records
export function toKanbanStages(stages: StageRow[], totals: Map<string, number>, params: KanbanBoardParams): KanbanStage[] {
  const stageFilter = params.columnFilters?.find((filter) => filter.id === 'stageName')?.value
  const stageNames = Array.isArray(stageFilter) && stageFilter.length > 0 ? (stageFilter as string[]) : null

  const active = stages.filter((stage) => stage.isActive && !stage.deletedAt)
  const others = stages.filter((stage) => (!stage.isActive || stage.deletedAt) && (totals.get(stage.code) ?? 0) > 0)

  return [...active, ...others]
    .filter((stage) => !stageNames || stageNames.includes(stage.name))
    .map(({ code, name, color, isActive, deletedAt, probability, status }) => ({
      code,
      name,
      color,
      isActive: isActive && !deletedAt,
      ...(probability !== undefined ? { probability } : {}),
      ...(status !== undefined ? { status } : {})
    }))
}
