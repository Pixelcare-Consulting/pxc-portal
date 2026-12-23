import { z } from 'zod'

import { optionalNumber, optionalString } from '@/schema/common'
import { optionalEmail, optionalText } from '@/schema/business-partner'
import { importCode, importText, toImportBatchSchema } from '@/schema/import'
import { LEAD_IMPORT_BATCH_SIZE } from '@/constants/import'

const optionalCode = z.string().trim().nullish()

export const leadFormSchema = z.object({
  code: z.number(), //* -1 on create
  name: z.string().trim().min(1, 'Name is required').max(100, 'Must be at most 100 characters'),
  legacyCode: optionalText(50),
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

//* keys are the sheet headers, so an issue path is already the field label
export const leadImportRowSchema = z.object({
  //! uppercased, so case never splits a duplicate
  Legacy_ID: z
    .string()
    .trim()
    .min(1, 'Legacy ID is required')
    .max(50, 'Must be at most 50 characters')
    .transform((value) => value.toUpperCase()),
  Name: z.string().trim().min(1, 'Name is required').max(100, 'Must be at most 100 characters'),
  Contact_Name: importText(50),
  Contact_Position: importText(90),
  Tel_1: importText(20),
  Tel_2: importText(20),
  Mobile_Phone: importText(50),
  Email: importText(100).pipe(z.email('E-Mail is invalid').nullable()),
  Website: importText(100),
  Address_Name: importText(50),
  Street: importText(100),
  Block: importText(100),
  City: importText(100),
  Country_Code: importCode,
  State_Code: importCode,
  Zip_Code: importText(20),
  Industry_Code: importCode,
  Source_Code: importCode,
  Priority_Code: importCode,
  Contact_Method_Code: importCode,
  Stage_Code: importCode,
  Handled_By_Username: optionalString.transform((value) => value?.toLowerCase() ?? null),
  Sales_Employee_Code: optionalString
    .refine((value) => value === null || /^[1-9]\d{0,8}$/.test(value), { message: 'Sales Employee Code must be a whole number' })
    .transform((value) => (value ? Number(value) : null)),
  Freelance_Partner: importText(100),
  Main_Problem: optionalString,
  Remarks: optionalString
})

export const leadImportBatchSchema = toImportBatchSchema(LEAD_IMPORT_BATCH_SIZE)

export type LeadImportRow = z.infer<typeof leadImportRowSchema>
export type LeadForm = z.infer<typeof leadFormSchema>
export type ConvertLeadForm = z.infer<typeof convertLeadFormSchema>
