import { z } from 'zod'

import { optionalString } from '@/schema/common'

export const leadStageUpdateFormSchema = z.object({
  leadCode: z.number(),
  newStageCode: z.string().trim().min(1, { message: 'New stage is required' }),
  remarks: optionalString
})

export const opportunityStageUpdateFormSchema = z.object({
  opportunityCode: z.number(),
  newStageCode: z.string().trim().min(1, { message: 'New stage is required' }),
  remarks: optionalString
})

export type LeadStageUpdateForm = z.infer<typeof leadStageUpdateFormSchema>
export type OpportunityStageUpdateForm = z.infer<typeof opportunityStageUpdateFormSchema>
