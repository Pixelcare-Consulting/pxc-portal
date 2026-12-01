import { REF_CODE_SEPARATOR, REF_COMMON_MODULE } from '@/constants/references'
import { z } from 'zod'

import { optionalString } from '@/schema/common'

export const refCommonFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, { message: 'Code is required' })
    .transform((value) => value.toUpperCase().replace(/\s+/g, REF_CODE_SEPARATOR)),
  name: z.string().trim().min(1, { message: 'Name is required' }),
  description: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value ?? ''),
  color: z.string().trim().nullish(),
  sortOrder: z.coerce.number().int({ message: 'Order must be a whole number' }).min(1, { message: 'Order is required' }),
  isActive: z.boolean(),
  isDefault: z.boolean()
})

export const refParamsSchema = z.object({ key: z.enum(REF_COMMON_MODULE) })

//* import cell holding a ref code, codes are stored uppercase
export const importRefCode = (message: string) =>
  z
    .string()
    .trim()
    .min(1, message)
    .transform((value) => value.toUpperCase())

export const importOptionalRefCode = optionalString.transform((value) => value?.toUpperCase() ?? null)

export type RefCommonForm = z.infer<typeof refCommonFormSchema>
export type RefParamsSchema = z.infer<typeof refParamsSchema>
