import { REF_COMMON_BY_PATH, REF_COMMON_MAPPING } from '@/constants/references'
import { RefCommonKey } from '@/types/references'

//* fails closed, an unknown, misspelled or moved path resolves to null and the page 404s
export function getRefCommonKeyByPath(group: string, slug: string): RefCommonKey | null {
  return REF_COMMON_BY_PATH.get(`${group}/${slug}`) ?? null
}

//* a copy with one entry moved, the same array when nothing moves
export function moveEntry<T>(entries: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= entries.length || to >= entries.length) return entries

  const next = [...entries]
  const [entry] = next.splice(from, 1)
  next.splice(to, 0, entry)

  return next
}

//* feeds generateStaticParams for /references/[group]/[key]
export function getRefCommonPaths() {
  return Object.values(REF_COMMON_MAPPING).map(({ group, slug }) => ({ group, key: slug }))
}
