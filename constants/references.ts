import { Prisma } from '@/prisma/generated/client'
import { PModels } from '@/types/prisma'
import {
  RefCommonEntry,
  RefCommonKey,
  RefCommonMappingValue,
  RefCommonSeed,
  RefCommonShapeGuard,
  RefGroup,
  RefLeadStageSeed,
  RefMenuGroup,
  RefOpportunityStageSeed,
  RefUncommonKey,
  RefUncommonMappingValue
} from '@/types/references'

export const REF_ROUTE_PREFIX = '/settings/references'
export const REF_CODE_SEPARATOR = '-'
export const REF_DEFAULT_COMMON_MODEL = 'RefIndustry'

export const REF_COMMON_MODULE = [
  'RefIndustry',
  'RefContactMethod',
  'RefSource',
  'RefPriority',
  'RefProductService',
  'RefCalendarEventType'
] as const satisfies (keyof PModels)[]

//* a ref-common model that drifts from the RefIndustry shape fails this guard
//* a failure is the signal to move that model to an uncommon reference with its own route and form
export const REF_COMMON_SHAPE_GUARD: RefCommonShapeGuard = {
  RefIndustry: true,
  RefContactMethod: true,
  RefSource: true,
  RefPriority: true,
  RefProductService: true,
  RefCalendarEventType: true
}

//* a group's object key becomes its URL segment, renaming a key changes routes, renaming its `title` only changes what shows
export const REF_GROUPS = {
  leads: { title: 'Leads', description: 'Options used when tracking leads.' },
  opportunities: { title: 'Opportunities', description: 'Options used when tracking opportunities.' },
  sales: { title: 'Sales', description: 'Options shared by leads and opportunities.' },
  calendar: { title: 'Calendar', description: 'Options used by the calendar.' }
} as const satisfies Record<string, RefGroup>

//! keep here, moving it to lib/references.ts makes constants and lib import each other
function toRefCommonMapping(value: Omit<RefCommonMappingValue, 'url'>): RefCommonMappingValue {
  return { ...value, url: `${REF_ROUTE_PREFIX}/${value.group}/${value.slug}` }
}

export const REF_COMMON_MAPPING: Record<RefCommonKey, RefCommonMappingValue> = {
  RefIndustry: toRefCommonMapping({
    key: 'RefIndustry',
    group: 'leads',
    slug: 'industries',
    title: 'Industries',
    description: 'The industry a lead belongs to.'
  }),
  RefContactMethod: toRefCommonMapping({
    key: 'RefContactMethod',
    group: 'leads',
    slug: 'contact-methods',
    title: 'Contact Methods',
    description: 'How a lead prefers to be contacted.'
  }),
  RefSource: toRefCommonMapping({
    key: 'RefSource',
    group: 'sales',
    slug: 'sources',
    title: 'Sources',
    description: 'Where a lead or opportunity came from.'
  }),
  RefPriority: toRefCommonMapping({
    key: 'RefPriority',
    group: 'sales',
    slug: 'priorities',
    title: 'Priorities',
    description: 'How urgent a lead or opportunity is.'
  }),
  RefProductService: toRefCommonMapping({
    key: 'RefProductService',
    group: 'opportunities',
    slug: 'products-services',
    title: 'Products & Services',
    description: 'The products and services an opportunity can discuss.'
  }),
  RefCalendarEventType: toRefCommonMapping({
    key: 'RefCalendarEventType',
    group: 'calendar',
    slug: 'event-types',
    title: 'Event Types',
    description: 'The kinds of events on the calendar.',
    //! solid only, a soft fill is too pale for the calendar's dots and legend
    colorFamilies: ['solid']
  })
}

//* references that outgrew the ref-common shape and own a static route folder
//* to move one here: drop its key from REF_COMMON_MODULE, add it below, then create the route folder
export const REF_UNCOMMON_MODULE = ['RefLeadStage', 'RefOpportunityStage'] as const satisfies (keyof PModels)[]

//* the uncommon twin of REF_COMMON_MAPPING, one lookup for a reference's title, description and url
//* keyed by model name so a page reads `REF_UNCOMMON_MAPPING.RefOpportunityStage` instead of keeping its own copy
export const REF_UNCOMMON_MAPPING: Record<RefUncommonKey, RefUncommonMappingValue> = {
  RefLeadStage: {
    key: 'RefLeadStage',
    group: 'leads',
    title: 'Stages',
    url: `${REF_ROUTE_PREFIX}/leads/stages`,
    description: 'The stages a lead moves through and which ones create it in SAP.'
  },
  RefOpportunityStage: {
    key: 'RefOpportunityStage',
    group: 'opportunities',
    title: 'Stages',
    url: `${REF_ROUTE_PREFIX}/opportunities/stages`,
    description: 'The stages an opportunity moves through and their win probability.'
  }
}

export const REF_UNCOMMON_MENU: RefUncommonMappingValue[] = Object.values(REF_UNCOMMON_MAPPING)

//* the references tab cards, grouped and sorted by title
export const REF_MENU_GROUPS: RefMenuGroup[] = Object.entries(REF_GROUPS)
  .map(([group, { title, description }]) => ({
    title,
    description,
    menu: [...Object.values(REF_COMMON_MAPPING), ...REF_UNCOMMON_MENU]
      .filter((item) => item.group === group)
      .sort((a, b) => a.title.localeCompare(b.title))
  }))
  .filter((group) => group.menu.length > 0)

//* '<group>/<slug>' -> model key, so /settings/references/[group]/[key] can resolve a URL without trusting the segments
export const REF_COMMON_BY_PATH = new Map<string, RefCommonKey>(
  Object.values(REF_COMMON_MAPPING).map((mapping) => [`${mapping.group}/${mapping.slug}`, mapping.key])
)

//* model key -> its delegate property on the Prisma client
//! lives here, not in lib/references-model.ts, so prisma/seed.ts can reach it without importing the lib/db singleton
export const REF_COMMON_MODELS = {
  RefIndustry: 'refIndustry',
  RefContactMethod: 'refContactMethod',
  RefSource: 'refSource',
  RefPriority: 'refPriority',
  RefProductService: 'refProductService',
  RefCalendarEventType: 'refCalendarEventType'
} as const satisfies Record<RefCommonKey, keyof Prisma.TransactionClient>

export const REF_UNCOMMON_MODELS = {
  RefLeadStage: 'refLeadStage',
  RefOpportunityStage: 'refOpportunityStage'
} as const satisfies Record<RefUncommonKey, keyof Prisma.TransactionClient>

//* matches separators at the start or end, so a name ending in punctuation keeps no dangling one
const REF_CODE_TRIM_REGEX = new RegExp(`^[${REF_CODE_SEPARATOR}]+|[${REF_CODE_SEPARATOR}]+$`, 'g')

//* format ref code separate by REF_CODE_SEPARATOR
export function toRefCode(name: string) {
  return name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, REF_CODE_SEPARATOR)
    .replace(REF_CODE_TRIM_REGEX, '')
}

//* add `description` to any entry that needs one, the others seed an empty one
const DEFAULT_REF_COMMON_ENTRIES = {
  RefIndustry: [
    { name: 'Manufacturing' },
    { name: 'Distribution / Trading' },
    { name: 'Retail' },
    { name: 'Food & Beverage' },
    { name: 'Services' },
    { name: 'Construction' },
    { name: 'Healthcare' },
    { name: 'Agriculture' },
    { name: 'Automotive' },
    { name: 'Education' },
    { name: 'Energy & Utilities' },
    { name: 'Financial Services' },
    { name: 'Hospitality & Tourism' },
    { name: 'IT & Technology' },
    { name: 'Logistics & Transport' },
    { name: 'Pharmaceutical' },
    { name: 'Real Estate' },
    { name: 'Telecommunications' },
    { name: 'Government / Non-profit' },
    { name: 'Other' },
    { name: 'Electronics & Semiconductors' },
    { name: 'Engineering & Construction' },
    { name: 'For Verification' }
  ],
  RefContactMethod: [
    { name: 'Call' },
    { name: 'SMS' },
    { name: 'Email' },
    { name: 'Viber' },
    { name: 'WhatsApp' },
    { name: 'Teams' },
    { name: 'Zoom' }
  ],
  RefSource: [
    { name: 'Social media' },
    { name: 'Website' },
    { name: 'Webinar / event' },
    { name: 'Email campaign' },
    { name: 'Ads / content download' },
    { name: 'Partner / marketplace' },
    { name: 'Referral' },
    { name: 'Telemarketing' },
    { name: 'Inbound call' },
    { name: 'Existing client' },
    { name: 'Sales own lead' },
    { name: 'Freelance partner' },
    { name: 'Marketing effort' },
    { name: 'Pipeline before the hub' },
    { name: 'Brevo import' }
  ],
  RefPriority: [{ name: 'Low' }, { name: 'Normal' }, { name: 'Medium' }, { name: 'High' }],
  RefProductService: [
    { name: 'SAP Business One' },
    { name: 'ERPNext' },
    { name: 'Computec WMS' },
    { name: 'Zeoniq POS' },
    { name: 'Field Service Management' },
    { name: 'E-Invoicing (EIS)' }
  ],
  RefCalendarEventType: [{ name: 'Meeting' }, { name: 'Call' }, { name: 'Demo' }, { name: 'Site Visit' }, { name: 'Task', isSystem: true }]
} as const satisfies Record<RefCommonKey, readonly RefCommonEntry[]>

//* each model's default is pinned to the names in its own entry list, so a typo fails the build
type RefCommonDefaultNames = { [K in RefCommonKey]?: (typeof DEFAULT_REF_COMMON_ENTRIES)[K][number]['name'] }

//* models left out get no default
const DEFAULT_REF_COMMON_DEFAULT_NAMES: RefCommonDefaultNames = {
  RefPriority: 'Normal',
  RefCalendarEventType: 'Meeting'
}

export const DEFAULT_REF_COMMONS = Object.entries(DEFAULT_REF_COMMON_ENTRIES).map(([key, value]) => {
  const refCommonKey = key as RefCommonKey

  //* the wide type, since the literals only matter for the default names above
  const entries = value as readonly RefCommonEntry[]

  const defaultName = DEFAULT_REF_COMMON_DEFAULT_NAMES[refCommonKey]
  const defaultIndex = defaultName ? entries.findIndex((entry) => entry.name === defaultName) : -1

  return {
    key: refCommonKey,
    data: entries.map<RefCommonSeed>(({ name, description, isSystem }, index) => ({
      code: toRefCode(name),
      name,
      description: description ?? '',
      color: '',
      sortOrder: index + 1,
      isActive: true,
      isSystem: isSystem ?? false,
      isDefault: defaultIndex === -1 ? false : index === defaultIndex
    }))
  }
})

//* uncommon, seeded on its own since the common loop can't carry the sap flag
const DEFAULT_REF_LEAD_STAGE_ENTRIES: (Pick<RefLeadStageSeed, 'name'> &
  Partial<Pick<RefLeadStageSeed, 'isSystem' | 'isDefault' | 'shouldCreateSapLead'>>)[] = [
  { name: 'New: to verify', isDefault: true },
  { name: 'Verified' },
  { name: 'Questionnaire sent' },
  { name: 'Assessing' },
  { name: 'Lead qualified', shouldCreateSapLead: true },
  { name: 'Nurturing' },
  { name: 'Not a true lead', isSystem: true },
  { name: 'Converted', isSystem: true }
]

export const DEFAULT_REF_LEAD_STAGES = DEFAULT_REF_LEAD_STAGE_ENTRIES.map<RefLeadStageSeed>(
  ({ name, isSystem, isDefault, shouldCreateSapLead }, index) => ({
    code: toRefCode(name),
    name,
    description: '',
    color: '',
    sortOrder: index + 1,
    isActive: true,
    isSystem: isSystem ?? false,
    isDefault: isDefault ?? false,
    shouldCreateSapLead: shouldCreateSapLead ?? false
  })
)

//* uncommon, seeded on its own since the common loop can't carry probability and status
const DEFAULT_REF_OPPORTUNITY_STAGE_ENTRIES: (Pick<RefOpportunityStageSeed, 'name' | 'probability' | 'status'> & {
  isSystem?: boolean
  isDefault?: boolean
})[] = [
  { name: 'New: to schedule', probability: 5, status: 'OPEN', isDefault: true },
  { name: 'Discovery meeting', probability: 10, status: 'OPEN' },
  { name: 'Qualified opportunity', probability: 30, status: 'OPEN' },
  { name: 'Proposal sent', probability: 50, status: 'OPEN' },
  { name: 'Negotiation', probability: 75, status: 'OPEN' },
  { name: 'Closed won', probability: 100, status: 'WON', isSystem: true },
  { name: 'Closed lost', probability: 0, status: 'LOST', isSystem: true }
]

export const DEFAULT_REF_OPPORTUNITY_STAGES = DEFAULT_REF_OPPORTUNITY_STAGE_ENTRIES.map<RefOpportunityStageSeed>(
  ({ name, probability, status, isSystem, isDefault }, index) => ({
    code: toRefCode(name),
    name,
    description: '',
    color: '',
    probability,
    status,
    sortOrder: index + 1,
    isActive: true,
    isSystem: isSystem ?? false,
    isDefault: isDefault ?? false
  })
)
