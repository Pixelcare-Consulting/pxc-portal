import { z } from 'zod'

import { optionalString } from '@/schema/common'

//* import cell, blank is stored as null
export const importText = (max: number) => optionalString.pipe(z.string().max(max, `Must be at most ${max} characters`).nullable())

//* import cell holding a code, codes are stored uppercase
export const importCode = optionalString.transform((value) => value?.toUpperCase() ?? null)

export const toImportBatchSchema = (maxRows: number) =>
  z.object({
    rows: z
      .array(z.object({ rowNumber: z.number().int().positive(), values: z.record(z.string(), z.string()) }))
      .min(1)
      .max(maxRows)
  })
