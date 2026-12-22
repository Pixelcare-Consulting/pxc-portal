import db from '@/lib/db'
import { Prisma } from '@/prisma/generated/client'
import { REF_COMMON_MODELS, REF_UNCOMMON_MODELS } from '@/constants/references'
import { RefCommonDelegate, RefCommonKey, RefKey, RefOrderDelegate, RefUncommonKey } from '@/types/references'

//* delegates can't be indexed by a union key, so they collapse to one shared type, safe because of REF_COMMON_SHAPE_GUARD
//! this module imports `db`, server-side only, never import it from a client component
export function getRefCommonModel(key: RefCommonKey, tx?: Prisma.TransactionClient) {
  const client = tx ?? db
  return client[REF_COMMON_MODELS[key]] as unknown as RefCommonDelegate
}

//* a common or uncommon reference, limited to the columns every reference model has
export function getRefOrderModel(key: RefKey, tx?: Prisma.TransactionClient) {
  const client = tx ?? db
  const modelName = key in REF_COMMON_MODELS ? REF_COMMON_MODELS[key as RefCommonKey] : REF_UNCOMMON_MODELS[key as RefUncommonKey]

  return client[modelName] as unknown as RefOrderDelegate
}

//! one order write per reference at a time, held until the transaction ends
export async function lockRefOrder(key: RefKey, tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ref-order:${key}`}))`
}

//* the next free place, so a new or restored entry goes last
export async function getNextRefSortOrder(key: RefKey, tx: Prisma.TransactionClient) {
  await lockRefOrder(key, tx)
  const { _max } = await getRefOrderModel(key, tx).aggregate({ where: { deletedAt: null }, _max: { sortOrder: true } })
  return (_max.sortOrder ?? 0) + 1
}

//* uncommon references own their model and columns, so each states how to count itself
//* keyed by REF_UNCOMMON_MAPPING's key, so a count's url comes from the mapping, not a second copy
export const REF_UNCOMMON_COUNTERS: Record<RefUncommonKey, () => Promise<number>> = {
  RefLeadStage: () => db.refLeadStage.count({ where: { deletedAt: null } }),
  RefOpportunityStage: () => db.refOpportunityStage.count({ where: { deletedAt: null } })
}
