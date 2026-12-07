import { z } from 'zod'

import { ReportType } from '@/prisma/generated/enums'
import { REPORT_MODULE_KEYS } from '@/constants/report'

export const reportFormSchema = z.object({
  code: z.coerce.number(),
  title: z.string().trim().min(1, { message: 'Title is required' }),
  fileName: z.string().trim().min(1, { message: 'File name is required' }),
  description: z.string().trim().nullish(),
  type: z.enum(ReportType, { message: 'Type is required' }),
  moduleKey: z.enum(REPORT_MODULE_KEYS, { message: 'Module is required' }),
  isDefault: z.boolean(),
  isActive: z.boolean(),
  data: z.string().min(1, { message: 'Design the report before saving' })
})

export type ReportForm = z.infer<typeof reportFormSchema>

export const reportModuleSchema = z.object({ moduleKey: z.enum(REPORT_MODULE_KEYS) })
