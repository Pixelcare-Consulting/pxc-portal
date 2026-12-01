import { z } from 'zod'

import { optionalNumber } from '@/schema/common'
import { optionalEmail, optionalText } from '@/schema/business-partner'

const optionalCode = z.string().trim().nullish()

export const leadFormSchema = z.object({
  code: z.number(), //* -1 on create
  name: z.string().trim().min(1, 'Name is required').max(100, 'Must be at most 100 characters'),
  contactName: optionalText(50),
  contactPosition: optionalText(90),
  tel1: optionalText(20),
  tel2: optionalText(20),
  mobilePhone: optionalText(50),
  email: optionalEmail,
  website: optionalText(100),
  industryCode: optionalCode,
  addressName: optionalText(50),
  street: optionalText(100),
  block: optionalText(100),
  city: optionalText(100),
  state: optionalText(3),
  zipCode: optionalText(20),
  country: optionalText(3),
  sourceCode: optionalCode,
  priorityCode: optionalCode,
  preferredContactMethodCode: optionalCode,
  stageCode: z.string().trim().min(1, 'Stage is required'),
  handledByCode: optionalNumber,
  salesPersonCode: optionalNumber,
  salesPersonName: optionalText(155),
  freelancePartner: optionalText(100),
  mainProblemToSolve: z.string().trim().nullish(),
  remark: z.string().trim().nullish()
})

//* each section can be turned off, so its fields are only checked when it is on
export const convertLeadFormSchema = z
  .object({
    leadCode: z.number(),
    CardName: z.string().trim().min(1, 'Name is required').max(100, 'Must be at most 100 characters'),
    GroupCode: z.coerce.number().int().positive('Customer Group is required'),
    Currency: optionalText(3),
    FederalTaxID: optionalText(32),
    CompanyPrivate: z.enum(['cCompany', 'cPrivate', 'cGovernment', 'cEmployee'], { message: 'Type of Business is required' }),
    SalesPersonCode: z.coerce.number().int(),
    Phone1: optionalText(20),
    Phone2: optionalText(20),
    Cellular: optionalText(50),
    EmailAddress: optionalEmail,
    Website: optionalText(100),
    hasAddress: z.boolean(),
    address: z.object({
      AddressName: optionalText(50),
      Street: optionalText(100),
      Block: optionalText(100),
      City: optionalText(100),
      ZipCode: optionalText(20),
      Country: optionalText(3),
      State: optionalText(3)
    }),
    hasContact: z.boolean(),
    contact: z.object({
      Name: optionalText(50),
      Position: optionalText(90),
      E_Mail: optionalEmail,
      Phone1: optionalText(20),
      MobilePhone: optionalText(50)
    })
  })
  .superRefine((form, ctx) => {
    if (form.hasAddress && !form.address.AddressName) {
      ctx.addIssue({ code: 'custom', path: ['address', 'AddressName'], message: 'Address ID is required' })
    }

    if (form.hasContact && !form.contact.Name) {
      ctx.addIssue({ code: 'custom', path: ['contact', 'Name'], message: 'Contact ID is required' })
    }
  })

export const leadCodeSchema = z.object({ code: z.number() })

export type LeadForm = z.infer<typeof leadFormSchema>
export type ConvertLeadForm = z.infer<typeof convertLeadFormSchema>
