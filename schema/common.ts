import { z } from 'zod'

export const paramsSchema = z.object({
  code: z.number().min(1, { message: 'Please enter an code.' })
})

export type Params = z.infer<typeof paramsSchema>

export const optionalNumber = z.coerce
  .number()
  .int()
  .nullish()
  .transform((v) => (v ? v : null))

export const optionalString = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? v : null))

//* the reason dialog for activities and calendar events
export const cancelReasonFormSchema = z.object({
  reason: z.string().trim().min(1, 'Reason is required').max(500, 'Must be at most 500 characters')
})

export const cancelRecordSchema = cancelReasonFormSchema.extend({ code: z.number() })

export type CancelReasonForm = z.infer<typeof cancelReasonFormSchema>
export type CancelRecordInput = z.infer<typeof cancelRecordSchema>
