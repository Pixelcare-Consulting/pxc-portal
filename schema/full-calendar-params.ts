import { z } from 'zod'

//* no page or perPage, a calendar loads one date window instead of a page
//* the filter fields match dataTableParamsSchema so the where builders take them unchanged
export const calendarEventParamsSchema = z.object({
  start: z.date(),
  end: z.date(),
  globalFilter: z.string().optional(),
  columnFilters: z.array(z.object({ id: z.string(), value: z.unknown() })).optional(),
  isShowDeleted: z.boolean().optional(),
  isShowCancelled: z.boolean().optional() //* blank shows them
})

export type CalendarEventParams = z.infer<typeof calendarEventParamsSchema>
