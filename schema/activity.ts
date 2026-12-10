import { z } from 'zod'

import { optionalNumber } from '@/schema/common'
import { dataTableParamsSchema } from '@/schema/data-table'
import { optionalText } from '@/schema/business-partner'
import { richTextSchema } from '@/schema/rich-text'

const TASK_STATUSES = ['OPEN', 'DONE', 'CANCELLED'] as const

//* an empty input sends '', the action stores null
export const optionalLink = z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Enter a valid link, like https://example.com' })]).nullish()

const activityBaseSchema = z.object({
  code: z.number().nullish(),
  opportunityCode: optionalNumber, //* blank for a general task or event
  opportunityTitle: z.string().optional(), //* display only, filled from the picker
  title: z.string().trim().min(1, 'Title is required').max(200, 'Must be at most 200 characters'),
  description: optionalText(500),
  body: richTextSchema.nullish(),
  isAllDay: z.boolean()
})

const taskFormSchema = activityBaseSchema.extend({
  type: z.literal('TASK'),
  dueDate: z.date({ error: 'Due date is required' }),
  priorityCode: z.string().trim().min(1, 'Priority is required'),
  assigneeCode: z.coerce.number().int().positive('Assignee is required')
})

const eventFormSchema = activityBaseSchema.extend({
  type: z.literal('EVENT'),
  typeCode: z.string().trim().min(1, 'Event type is required'),
  startDate: z.date({ error: 'Start is required' }),
  endDate: z.date({ error: 'End is required' }),
  participantCodes: z.array(z.coerce.number().int()),
  leadCode: optionalNumber,
  leadName: z.string().optional(), //* display only, filled from the picker
  link: optionalLink
})

export const activityFormSchema = z.discriminatedUnion('type', [taskFormSchema, eventFormSchema]).superRefine((form, ctx) => {
  if (form.type === 'EVENT' && form.endDate < form.startDate) {
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End must be on or after start' })
  }
})

export const activityStatusSchema = z.object({ code: z.number(), status: z.enum(TASK_STATUSES) })

export const activityCodeSchema = z.object({ code: z.number() })

//* filters arrive in the data table shape, so the toolbar filters are reused
export const activitiesPageSchema = z.object({
  opportunityCode: z.number(),
  cursor: z.string().nullish(),
  globalFilter: z.string().trim().max(200).optional(),
  columnFilters: dataTableParamsSchema.shape.columnFilters,
  isShowDeleted: z.boolean()
})

export type ActivityForm = z.infer<typeof activityFormSchema>
export type ActivityFormInput = z.input<typeof activityFormSchema>
export type ActivityStatusInput = z.infer<typeof activityStatusSchema>
export type ActivitiesPageInput = z.infer<typeof activitiesPageSchema>
