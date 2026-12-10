import { z } from 'zod'

import { optionalNumber } from '@/schema/common'
import { optionalLink } from '@/schema/activity'

export const calendarEventFormSchema = z
  .object({
    typeCode: z.string().trim().min(1, { message: 'Type is required' }),
    title: z.string().trim().min(1, { message: 'Title is required' }).max(200, 'Must be at most 200 characters'),
    description: z.string().trim().optional(),
    startDate: z.date({ error: 'Start date is required' }),
    endDate: z.date({ error: 'End date is required' }),
    isAllDay: z.boolean(),
    participantCodes: z.array(z.coerce.number().int()),
    leadCode: optionalNumber,
    leadName: z.string().optional(), //* display only, filled from the picker
    link: optionalLink,
    notes: z.string().trim().optional()
  })
  //! the database cannot check this, prisma has no check constraint
  .refine(({ startDate, endDate }) => endDate >= startDate, {
    message: 'End date must be on or after the start date',
    path: ['endDate']
  })

export const calendarEventCodeSchema = z.object({ code: z.number() })

export type CalendarEventForm = z.infer<typeof calendarEventFormSchema>
export type CalendarEventFormInput = z.input<typeof calendarEventFormSchema>
