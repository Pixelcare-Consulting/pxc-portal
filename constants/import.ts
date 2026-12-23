import { ImportErrorEntry, ImportStats } from '@/types/import'

//* served from public/, one entry per module
export const IMPORT_TEMPLATE_PATHS = {
  LEADS: '/import-templates/lead-import-template.xlsx'
} as const

export const IMPORT_BATCH_SIZE = 50

//* smaller, each row can call sap
export const LEAD_IMPORT_BATCH_SIZE = 10

export const IMPORT_GENERAL_FIELD = 'General'

export const IMPORT_GENERIC_ERROR_ENTRY: ImportErrorEntry = {
  field: IMPORT_GENERAL_FIELD,
  message: 'Something went wrong while saving this row'
}

export const INITIAL_IMPORT_STATS: ImportStats = { total: 0, processed: 0, imported: 0, progress: 0, errors: [] }

//* model field to sheet header
//! columns map by position, keep this order in sync with the template
export const LEAD_IMPORT_COLUMNS = {
  legacyCode: 'Legacy_ID',
  name: 'Name',
  contactName: 'Contact_Name',
  contactPosition: 'Contact_Position',
  tel1: 'Tel_1',
  tel2: 'Tel_2',
  mobilePhone: 'Mobile_Phone',
  email: 'Email',
  website: 'Website',
  addressName: 'Address_Name',
  street: 'Street',
  block: 'Block',
  city: 'City',
  country: 'Country_Code',
  state: 'State_Code',
  zipCode: 'Zip_Code',
  industryCode: 'Industry_Code',
  sourceCode: 'Source_Code',
  priorityCode: 'Priority_Code',
  preferredContactMethodCode: 'Contact_Method_Code',
  stageCode: 'Stage_Code',
  handledByCode: 'Handled_By_Username',
  salesPersonCode: 'Sales_Employee_Code',
  freelancePartner: 'Freelance_Partner',
  mainProblemToSolve: 'Main_Problem',
  remark: 'Remarks'
} as const

export const LEAD_IMPORT_HEADERS = Object.values(LEAD_IMPORT_COLUMNS)
