import db from '@/lib/db'
import { Prisma } from '@/prisma/generated/client'
import { REF_COMMON_MODELS } from '@/constants/references'
import { RefCommonDelegate, RefCommonKey, RefUncommonKey } from '@/types/references'

//* delegates can't be indexed by a union key, so they collapse to one shared type, safe because of REF_COMMON_SHAPE_GUARD
//! this module imports `db`, server-side only, never import it from a client component
export function getRefCommonModel(key: RefCommonKey, tx?: Prisma.TransactionClient) {
  const client = tx ?? db
  return client[REF_COMMON_MODELS[key]] as unknown as RefCommonDelegate
}

//* uncommon references own their model and columns, so each states how to count itself
//* keyed by REF_UNCOMMON_MAPPING's key, so a count's url comes from the mapping, not a second copy
export const REF_UNCOMMON_COUNTERS: Record<RefUncommonKey, () => Promise<number>> = {
  RefLeadStage: () => db.refLeadStage.count({ where: { deletedAt: null } }),
  RefOpportunityStage: () => db.refOpportunityStage.count({ where: { deletedAt: null } })
}
