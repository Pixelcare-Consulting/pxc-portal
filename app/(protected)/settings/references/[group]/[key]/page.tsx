import { notFound } from 'next/navigation'

import ContentContainer from '@/app/(protected)/_components/content-container'
import RefCommonContent from '../../_components/ref-common-content'
import { getRefCommonKeyByPath } from '@/lib/references'
import { getCurrentUserWithAbility } from '@/actions/user'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'

export default async function RefCommonPage({ params }: { params: Promise<{ group: string; key: string }> }) {
  const { group, key } = await params

  //* the segments are untrusted, only a path in REF_COMMON_MAPPING resolves to a model key
  const refCommonKey = getRefCommonKeyByPath(group, key)

  if (!refCommonKey) notFound()

  const currentUserWithAbility = await getCurrentUserWithAbility()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.REFERENCES)

  return (
    <ContentContainer>
      <RefCommonContent refCommonKey={refCommonKey} />
    </ContentContainer>
  )
}
