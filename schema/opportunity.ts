import { z } from 'zod'

import { optionalNumber } from '@/schema/common'
import { optionalText } from '@/schema/business-partner'

const optionalCode = z.string().trim().nullish()

export const OPPORTUNITY_LINK_TYPES = ['LEAD', 'BP'] as const

export const opportunityFormSchema = z
  .object({
    code: z.number(), //* -1 on create
    linkType: z.enum(OPPORTUNITY_LINK_TYPES),
    leadCode: optionalNumber,
    leadName: z.string().optional(), //* display only, filled from the picker
    cardCode: optionalCode,
    cardName: optionalCode,
    title: z.string().trim().min(1, 'Title is required').max(150, 'Must be at most 150 characters'),
    description: z.string().trim().nullish(),
    contactName: optionalText(100),
    stageCode: z.string().trim().min(1, 'Stage is required'),
    value: z.preprocess(
      (value) => (value === '' || value === null || value === undefined ? null : value),
      z.coerce.number().min(0, 'Value cannot be negative').nullable()
    ),
    currency: optionalText(3),
    expectedCloseDate: z.date().nullish(),
    actualCloseDate: z.date().nullish(),
    priorityCode: optionalCode,
    sourceCode: optionalCode,
    ownerCode: z.coerce.number().int().positive('Owner is required'),
    productCodes: z.array(z.string())
  })
  .superRefine((form, ctx) => {
    if (form.linkType === 'LEAD' && !form.leadCode) {
      ctx.addIssue({ code: 'custom', path: ['leadCode'], message: 'Lead is required' })
    }

    if (form.linkType === 'BP' && !form.cardCode) {
      ctx.addIssue({ code: 'custom', path: ['cardCode'], message: 'Business partner is required' })
    }
  })

export const opportunityCodeSchema = z.object({ code: z.number() })

export type OpportunityForm = z.infer<typeof opportunityFormSchema>
