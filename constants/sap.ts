export const REQUEST_TIMEOUT = 30_000 //* 30 seconds
export const SAP_UNREACHABLE_COOLDOWN = 15_000 //* after a call gets no answer, calls fail at once for this long
export const SAP_UNREACHABLE_CODE = 'SAP_UNREACHABLE' //* the code those fast failures carry
export const SESSION_TIMEOUT = 30 * 60 * 1000 //* fallback when sap does not report one
export const EXPIRY_BUFFER = 60 * 1000 //* treat a session as expired a minute early

export const SAP_LOGIN_RETRIES = 2 //* extra login tries when sap does not answer, so 3 in all
export const SAP_LOGIN_RETRY_DELAY = 1000 //* pause between those tries

//* the service layer api root, appended to SAP_BASE_URL
export const SAP_API_PATH = '/b1s/v2'

//* rows per page when walking a whole collection
export const SAP_DEFAULT_PAGE_SIZE = 500

//* turns paging off, only for small lookup lists, never master data
export const SAP_NO_PAGINATION = 'odata.maxpagesize=0'

export const DEFAULT_SAP_DATABASES = [
  { dbCode: 'PXC-LIVE_PH_2025', name: 'PXC PH', order: 1 },
  { dbCode: 'PXC-LIVE_SG_2025', name: 'PXC SG', order: 2 },
  { dbCode: 'PXC-LIVE_MY_2025', name: 'PXC MY', order: 3 },
  { dbCode: 'PXC-DB_PH_TESTING', name: 'PXC PH (Testing)', order: 4 },
  { dbCode: 'PXC-DB_SG_TESTING', name: 'PXC SG (Testing)', order: 5 }
]
