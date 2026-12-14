import { z } from 'zod'

import { dataTableParamsSchema } from '@/schema/data-table'

//* the table's search and filters, a board has no paging or sorting of its own
export const kanbanBoardParamsSchema = dataTableParamsSchema.pick({ globalFilter: true, columnFilters: true, isShowDeleted: true })

export const kanbanColumnParamsSchema = kanbanBoardParamsSchema.extend({
  stageCode: z.string().min(1),
  cursor: z.object({ stageChangedAt: z.iso.datetime(), id: z.string().min(1) })
})

export type KanbanBoardParams = z.infer<typeof kanbanBoardParamsSchema>
export type KanbanColumnParams = z.infer<typeof kanbanColumnParamsSchema>
