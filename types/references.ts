import { REF_COMMON_MODULE, REF_GROUPS, REF_UNCOMMON_MODULE } from '@/constants/references'
import { BadgeColorFamily } from '@/constants/color'
import { Prisma, RefIndustry, RefLeadStage, RefOpportunityStage } from '@/prisma/generated/client'

//* --- shared ---

export type RefGroup = { title: string; description?: string }
export type RefGroupKey = keyof typeof REF_GROUPS

//* the shape a hub card renders from, common and uncommon references both satisfy it
export type RefMenuItem = { title: string; url: string; group: RefGroupKey; description?: string }
export type RefMenuGroup = RefGroup & { menu: RefMenuItem[] }

//* --- common ---

export type RefCommonKey = (typeof REF_COMMON_MODULE)[number]

//* every ref-common model has identical columns, so RefIndustry's types stand in for all of them
export type RefCommon = RefIndustry
export type RefCommonWhereInput = Prisma.RefIndustryWhereInput
export type RefCommonOrderByWithRelationInput = Prisma.RefIndustryOrderByWithRelationInput
export type RefCommonDelegate = Prisma.RefIndustryDelegate

type RefCommonScalars<K extends RefCommonKey> = Prisma.TypeMap['model'][K]['payload']['scalars']

//* breaks the build when a model's columns drift from RefIndustry's, the signal to move it to an uncommon reference
export type RefCommonShapeGuard = {
  [K in RefCommonKey]: RefCommonScalars<K> extends RefCommon ? (RefCommon extends RefCommonScalars<K> ? true : false) : false
}

//* the seedable columns, `id` and audit columns are left to the seed script and schema defaults
export type RefCommonSeed = Pick<RefCommon, 'code' | 'name' | 'description' | 'color' | 'sortOrder' | 'isActive' | 'isSystem' | 'isDefault'>

//* the shape for DEFAULT_REF_COMMON_ENTRIES, `code` comes from the name and `description` defaults to ''
export type RefCommonEntry = { name: string; description?: string; isSystem?: boolean }

//* `url` comes from group and slug, so a slug rename can't put the hub out of sync with the route
//* `colorFamilies` narrows the swatches the form offers, blank offers them all
export type RefCommonMappingValue = RefMenuItem & { key: RefCommonKey; slug: string; colorFamilies?: BadgeColorFamily[] }

//* --- uncommon ---

export type RefUncommonKey = (typeof REF_UNCOMMON_MODULE)[number]

//* uncommon references own their route folder, so they state `url` verbatim
//! a reference moved here from common must keep its old url, the static folder overrides [group]/[key] at the same path
export type RefUncommonMappingValue = RefMenuItem & { key: RefUncommonKey }

//* --- reorder ---

export type RefKey = RefCommonKey | RefUncommonKey

//* only the columns every reference model has, so one delegate type covers common and uncommon models
export type RefOrderDelegate = Pick<Prisma.RefIndustryDelegate, 'findMany' | 'update' | 'aggregate'>

//* one row of the reorder dialog
export type RefOrderEntry = { code: string; name: string; color: string | null; isActive: boolean }

export type RefLeadStageSeed = Pick<
  RefLeadStage,
  'code' | 'name' | 'description' | 'color' | 'sortOrder' | 'isActive' | 'isSystem' | 'isDefault' | 'shouldCreateSapLead'
>

export type RefOpportunityStageSeed = Pick<
  RefOpportunityStage,
  'code' | 'name' | 'description' | 'color' | 'probability' | 'status' | 'sortOrder' | 'isActive' | 'isSystem' | 'isDefault'
>
