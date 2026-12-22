//* system lead stages, codes come from toRefCode
export const LEAD_STAGE_CODES = {
  CONVERTED: 'CONVERTED',
  NOT_A_TRUE_LEAD: 'NOT-A-TRUE-LEAD'
} as const

//* worked out from the sap code and the convert date, never stored
export const LEAD_SAP_STATUS_FILTER_ID = 'sapStatus'

export const LEAD_SAP_STATUS = { PORTAL_ONLY: 'Portal only', SAP_LEAD: 'SAP lead', CUSTOMER: 'Customer' } as const

export const LEAD_SAP_STATUS_OPTIONS = Object.values(LEAD_SAP_STATUS).map((value) => ({ label: value, value }))

//* the address id sap gets when the lead has no address name
export const DEFAULT_LEAD_ADDRESS_NAME = 'Main'

//* room for two sap calls of up to 60s each, a new login can still go past it
export const LEAD_SAP_TRANSACTION_TIMEOUT = 130_000
