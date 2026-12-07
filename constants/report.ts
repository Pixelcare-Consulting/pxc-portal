import { ReportType } from '@/prisma/generated/enums'

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  DASHBOARD: 'Dashboard',
  PAGINATED: 'Paginated'
}

export const REPORT_TYPE_OPTIONS = Object.values(ReportType).map((type) => ({ value: type, label: REPORT_TYPE_LABELS[type] }))

//* modules that open reports, and the variables each one fills in
export const REPORT_MODULES = {
  STANDALONE: { label: 'Standalone', params: [] },
  SALES_QUOTATION: { label: 'Sales Quotation', params: ['p_doc_entry'] }
} as const satisfies Record<string, { label: string; params: readonly string[] }>

export type ReportModuleKey = keyof typeof REPORT_MODULES

export const REPORT_MODULE_KEYS = Object.keys(REPORT_MODULES) as [ReportModuleKey, ...ReportModuleKey[]]

export const REPORT_MODULE_OPTIONS = REPORT_MODULE_KEYS.map((key) => ({ value: key, label: REPORT_MODULES[key].label }))

//! database types the adapter supports, the designer offers only these, each matches a stimulsoft serviceName
export const REPORT_DATABASES = {
  MS_SQL: 'MS SQL',
  POSTGRESQL: 'PostgreSQL'
} as const

export type ReportDatabase = (typeof REPORT_DATABASES)[keyof typeof REPORT_DATABASES]

//* report connection names, isPerCompany adds the session dbCode as the database
export const REPORT_CONNECTIONS = {
  SAP: { database: REPORT_DATABASES.MS_SQL, env: 'REPORT_CONNECTION_SAP', isPerCompany: true },
  PORTAL: { database: REPORT_DATABASES.POSTGRESQL, env: 'REPORT_CONNECTION_PORTAL', isPerCompany: false }
} as const satisfies Record<string, { database: ReportDatabase; env: string; isPerCompany: boolean }>

export type ReportConnectionName = keyof typeof REPORT_CONNECTIONS

export const REPORT_CONNECTION_NAMES = Object.keys(REPORT_CONNECTIONS) as ReportConnectionName[]

//* the variable every report gets, the selected sap database
export const REPORT_DB_CODE_PARAM = 'DbCode'

//* stimulsoft sends its data requests here, never to the adapter
export const REPORT_DATA_ROUTE = '/api/reports/data'

//* a new report opens with its type picked, like the add menu offers
export const getAddReportUrl = (type: ReportType) => `/reports/add?type=${type.toLowerCase()}`
