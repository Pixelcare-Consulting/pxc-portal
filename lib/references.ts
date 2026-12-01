import { REF_COMMON_BY_PATH, REF_COMMON_MAPPING } from '@/constants/references'
import { RefCommonKey } from '@/types/references'

//* fails closed, an unknown, misspelled or moved path resolves to null and the page 404s
export function getRefCommonKeyByPath(group: string, slug: string): RefCommonKey | null {
  return REF_COMMON_BY_PATH.get(`${group}/${slug}`) ?? null
}

//* feeds generateStaticParams for /references/[group]/[key]
export function getRefCommonPaths() {
  return Object.values(REF_COMMON_MAPPING).map(({ group, slug }) => ({ group, key: slug }))
}
