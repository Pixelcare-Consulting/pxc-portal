import { z } from 'zod'

import { refCommonFormSchema } from '@/schema/references'

//* the common fields plus the flag that creates the sap lead
export const refLeadStageFormSchema = refCommonFormSchema.extend({
  shouldCreateSapLead: z.boolean()
})

export type RefLeadStageForm = z.infer<typeof refLeadStageFormSchema>
