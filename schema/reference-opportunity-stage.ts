import { z } from 'zod'

import { OpportunityStatus } from '@/prisma/generated/enums'
import { refCommonFormSchema } from '@/schema/references'

//* the common fields plus the win percent and the status it gives an opportunity
export const refOpportunityStageFormSchema = refCommonFormSchema.extend({
  probability: z.coerce
    .number()
    .int({ message: 'Probability must be a whole number' })
    .min(0, { message: 'Probability must be 0 to 100' })
    .max(100, { message: 'Probability must be 0 to 100' }),
  status: z.enum(OpportunityStatus, { message: 'Status is required' })
})

export type RefOpportunityStageForm = z.infer<typeof refOpportunityStageFormSchema>
