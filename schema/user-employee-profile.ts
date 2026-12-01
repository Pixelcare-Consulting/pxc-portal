import { z } from 'zod'

import { dataTableParamsSchema } from '@/schema/data-table'

//* one row per active company, an empty code removes that company's link
export const employeeProfileRowSchema = z.object({
  dbCode: z.string().trim().min(1, 'Database is required'),
  employeeCode: z.string().trim().nullish(),
  employeeName: z.string().trim().nullish()
})

export const employeeDbCodeSchema = z.object({ dbCode: z.string().trim().min(1, 'Database is required') })

//* the departments the picker fetched once, sent along so each table request skips them
export const employeeTableLookupsSchema = z.object({
  departments: z.array(z.object({ Code: z.number(), Name: z.string() }))
})

export const employeeTableParamsSchema = dataTableParamsSchema.extend({
  dbCode: z.string().trim().min(1, 'Database is required'),
  lookups: employeeTableLookupsSchema
})

export type EmployeeProfileRow = z.infer<typeof employeeProfileRowSchema>
export type EmployeeTableLookups = z.infer<typeof employeeTableLookupsSchema>
export type EmployeeTableParams = z.infer<typeof employeeTableParamsSchema>
