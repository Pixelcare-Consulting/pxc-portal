import { notFound } from 'next/navigation'

import ContentContainer from '@/app/(protected)/_components/content-container'
import ViewRefCommon from './_components/view-ref-common'
import { getRefCommonByCode } from '@/actions/references'
import { getCurrentUserWithAbility } from '@/actions/user'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { getRefCommonKeyByPath } from '@/lib/references'

export default async function RefCommonViewPage({ params }: { params: Promise<{ group: string; key: string; code: string }> }) {
  const { group, key, code } = await params

  //* the segments are untrusted, only a path in REF_COMMON_MAPPING resolves to a model key
  const refCommonKey = getRefCommonKeyByPath(group, key)

  if (!refCommonKey) notFound()

  const [refCommon, currentUserWithAbility] = await Promise.all([getRefCommonByCode(code, refCommonKey), getCurrentUserWithAbility()])

  if (!refCommon) notFound()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.REFERENCES)

  return (
    <ContentContainer>
      <ViewRefCommon refCommonKey={refCommonKey} refCommon={refCommon} />
    </ContentContainer>
  )
}
