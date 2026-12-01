//* system lead stages, codes come from toRefCode
export const LEAD_STAGE_CODES = {
  CONVERTED: 'CONVERTED',
  NOT_A_TRUE_LEAD: 'NOT-A-TRUE-LEAD'
} as const

//* the address id sap gets when the lead has no address name
export const DEFAULT_LEAD_ADDRESS_NAME = 'Main'

//* sap calls inside a transaction need more than prisma's 5s default
export const LEAD_SAP_TRANSACTION_TIMEOUT = 30_000
