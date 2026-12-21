import { Icon, Icons } from '@/components/icons'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from './permission'

//* defaults only, the app reads these through settings, see lib/setting-defaults.ts
export const APP_CONFIG = {
  name: 'PXC Portal',
  fullName: 'Pixelcare Consulting Corporation Portal',
  description: 'A internal portal for Pixelcare Consulting.',
  company: 'Pixelcare Consulting Corporation',
  sidebarSubtitle: 'Pixelcare Consulting Corp.',
  signin: {
    eyebrow: 'PXC PORTAL · INTERNAL',
    title: 'Built for the people',
    titleHighlight: 'behind the projects.',
    description: "Pixelcare's internal workspace. The tools and records the team needs to keep daily work moving, all in one place.",
    keyPoints: ['Lead Management', 'Quotations', 'Reports', 'User Management', 'Role-Based Access', 'Multi-Tenant Access'],
    offices: ['Singapore', 'Malaysia', 'Philippines'],
    tagLine: 'WE DEVELOP, WE CARE'
  }
}

export type MenuItem = {
  title: string
  url: string
  icon?: Icon
  isDisabled?: boolean
  isExternal?: boolean
  items: MenuItem[]
  subjects?: string | string[]
  actions?: string | string[]
}

export type MenuGroup = {
  title?: string
  menu: MenuItem[]
}

export const MENU_GROUPS: MenuGroup[] = [
  {
    title: 'Modules',
    menu: [
      {
        title: 'Dashboard',
        url: '/dashboard',
        icon: Icons.dashboard,
        items: [],
        subjects: PERMISSIONS_CODES.DASHBOARD,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Users',
        url: '/users',
        icon: Icons.users,
        items: [],
        subjects: PERMISSIONS_CODES.USERS,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Roles',
        url: '/roles',
        icon: Icons.userKey,
        items: [],
        subjects: PERMISSIONS_CODES.ROLES,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Business Partners',
        url: '/business-partners',
        icon: Icons.handshake,
        items: [],
        subjects: PERMISSIONS_CODES.BUSINESS_PARTNERS,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Leads',
        url: '/leads',
        icon: Icons.userSearch,
        items: [],
        subjects: PERMISSIONS_CODES.LEADS,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Opportunities',
        url: '/opportunities',
        icon: Icons.briefcase,
        items: [],
        subjects: PERMISSIONS_CODES.OPPORTUNITIES,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Activities',
        url: '/activities',
        icon: Icons.task,
        items: [],
        subjects: PERMISSIONS_CODES.ACTIVITIES,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Calendar',
        url: '/calendar',
        icon: Icons.calendarDays,
        items: [],
        subjects: PERMISSIONS_CODES.CALENDAR,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Items',
        url: '/items',
        icon: Icons.package,
        items: [],
        subjects: PERMISSIONS_CODES.ITEMS,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Sales Quotations',
        url: '/sales-quotations',
        icon: Icons.recieptText,
        items: [],
        subjects: PERMISSIONS_CODES.SALES_QUOTATIONS,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Sales Orders',
        url: '/sales-orders',
        icon: Icons.packageCheck,
        items: [],
        subjects: PERMISSIONS_CODES.SALES_ORDERS,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Report Viewer',
        url: '/report-viewer',
        icon: Icons.reportViewer,
        items: [],
        subjects: PERMISSIONS_CODES.REPORT_VIEWER,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Reports',
        url: '/reports',
        icon: Icons.report,
        items: [],
        subjects: PERMISSIONS_CODES.REPORTS,
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      },
      {
        title: 'Settings',
        url: '/settings',
        icon: Icons.settings,
        items: [],
        //* either one opens settings, the page hides the tabs they can't see
        subjects: [PERMISSIONS_CODES.SETTINGS, PERMISSIONS_CODES.REFERENCES],
        actions: [PERMISSIONS_ALLOWED_ACTIONS.VIEW]
      }
    ]
  }
]
