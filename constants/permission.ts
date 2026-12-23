import { PermissionCreateManyInput } from '@/prisma/generated/models'

export const PERMISSIONS_ALLOWED_ACTIONS = {
  VIEW: 'view',
  CREATE: 'create',
  EDIT: 'edit',
  DELETE: 'delete',
  RESTORE: 'restore',
  IMPORT: 'import',
  EXPORT: 'export',
  ASSIGN: 'assign',
  COMPLETE: 'complete',
  REOPEN: 'reopen',
  CANCEL: 'cancel'
} as const

export const PERMISSIONS_CODES = {
  DASHBOARD: 'p-dashboard',
  ROLES: 'p-roles',
  USERS: 'p-users',
  SETTINGS: 'p-settings',
  REFERENCES: 'p-references',
  BUSINESS_PARTNERS: 'p-business-partners',
  ITEMS: 'p-items',
  SALES_QUOTATIONS: 'p-sales-quotations',
  SALES_ORDERS: 'p-sales-orders',
  LEADS: 'p-leads',
  OPPORTUNITIES: 'p-opportunities',
  LEAD_STAGE_UPDATES: 'p-lead-stage-updates',
  OPPORTUNITY_STAGE_UPDATES: 'p-opportunity-stage-updates',
  ACTIVITIES: 'p-activities',
  CALENDAR: 'p-calendar',
  REPORTS: 'p-reports',
  REPORT_VIEWER: 'p-report-viewer',
  TEST: 'p-test'
} as const

export const DEFAULT_PERMISSIONS: PermissionCreateManyInput[] = [
  {
    code: PERMISSIONS_CODES['DASHBOARD'],
    name: 'Dashboard',
    description: 'Dashboard Module',
    isParent: false,
    isSystem: true,
    parentCode: null,
    allowedActions: ['view']
  },
  {
    code: PERMISSIONS_CODES['USERS'],
    name: 'Users',
    description: 'Users Module',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'restore', 'export']
  },
  {
    code: PERMISSIONS_CODES['ROLES'],
    name: 'Roles',
    description: 'Roles Module',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'restore', 'export']
  },
  {
    code: PERMISSIONS_CODES['SETTINGS'],
    name: 'Settings',
    description: 'Settings Module',
    isParent: true,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'edit']
  },
  {
    code: PERMISSIONS_CODES['REFERENCES'],
    name: 'References',
    description: 'References Module',
    isParent: false,
    parentCode: PERMISSIONS_CODES['SETTINGS'],
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'restore', 'export']
  },
  {
    code: PERMISSIONS_CODES['BUSINESS_PARTNERS'],
    name: 'Business Partners',
    description: 'SAP Business Partners Module',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'export']
  },
  {
    code: PERMISSIONS_CODES['ITEMS'],
    name: 'Items',
    description: 'SAP Items Module',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'export']
  },
  {
    code: PERMISSIONS_CODES['SALES_QUOTATIONS'],
    name: 'Sales Quotations',
    description: 'SAP Sales Quotations Module',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'export']
  },
  {
    code: PERMISSIONS_CODES['SALES_ORDERS'],
    name: 'Sales Orders',
    description: 'SAP Sales Orders Module',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'export']
  },
  {
    code: PERMISSIONS_CODES['LEADS'],
    name: 'Leads',
    description: 'Leads Module',
    isParent: true,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'restore', 'import', 'export']
  },
  {
    code: PERMISSIONS_CODES['OPPORTUNITIES'],
    name: 'Opportunities',
    description: 'Opportunities Module',
    isParent: true,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'restore', 'export']
  },
  {
    code: PERMISSIONS_CODES['LEAD_STAGE_UPDATES'],
    name: 'Stage Updates',
    description: 'Moving a lead to a new stage, and its history',
    isParent: false,
    parentCode: PERMISSIONS_CODES['LEADS'],
    isSystem: true,
    allowedActions: ['view', 'create', 'edit']
  },
  {
    code: PERMISSIONS_CODES['OPPORTUNITY_STAGE_UPDATES'],
    name: 'Stage Updates',
    description: 'Moving an opportunity to a new stage, and its history',
    isParent: false,
    parentCode: PERMISSIONS_CODES['OPPORTUNITIES'],
    isSystem: true,
    allowedActions: ['view', 'create', 'edit']
  },
  {
    code: PERMISSIONS_CODES['ACTIVITIES'],
    name: 'Activities',
    description: 'Tasks and events, and who they are assigned to',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'restore', 'export', 'assign', 'complete', 'reopen', 'cancel']
  },
  {
    code: PERMISSIONS_CODES['CALENDAR'],
    name: 'Calendar',
    description: 'Events on the company calendar',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'restore', 'export', 'cancel', 'reopen']
  },
  {
    code: PERMISSIONS_CODES['REPORTS'],
    name: 'Reports',
    description: 'Designing and managing reports',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view', 'create', 'edit', 'delete', 'restore', 'export']
  },
  {
    code: PERMISSIONS_CODES['REPORT_VIEWER'],
    name: 'Report Viewer',
    description: 'Viewing the standalone reports',
    isParent: false,
    parentCode: null,
    isSystem: true,
    allowedActions: ['view']
  }
]
