import { notFound } from 'next/navigation'
import pluralize from 'pluralize'

import ContentContainer from '@/app/(protected)/_components/content-container'
import RefCommonForm from '../../../_components/ref-common-form'
import { getRefCommonByCode } from '@/actions/references'
import { getCurrentUserWithAbility } from '@/actions/user'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { REF_COMMON_MAPPING } from '@/constants/references'
import { getRefCommonKeyByPath } from '@/lib/references'

export default async function RefCommonPage({ params }: { params: Promise<{ group: string; key: string; code: string }> }) {
  const { group, key, code } = await params

  //* the segments are untrusted, only a path in REF_COMMON_MAPPING resolves to a model key
  const refCommonKey = getRefCommonKeyByPath(group, key)

  if (!refCommonKey) notFound()

  const isAdd = code === 'add'

  const [refCommon, currentUserWithAbility] = await Promise.all([
    isAdd ? null : getRefCommonByCode(code, refCommonKey),
    getCurrentUserWithAbility()
  ])

  if (!isAdd && !refCommon) notFound()

  //* check authorization for create, edit
  const requiredAction = isAdd ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
  authorizePage(currentUserWithAbility?.ability, requiredAction, PERMISSIONS_CODES.REFERENCES)

  const label = pluralize.singular(REF_COMMON_MAPPING[refCommonKey].title)

  const pageMetaData = isAdd
    ? { title: `Add ${label}`, description: `Fill in the form to create a new ${label.toLowerCase()}.` }
    : { title: `Edit ${label}`, description: `Edit the form to update this ${label.toLowerCase()}'s information.` }

  return (
    <ContentContainer>
      <RefCommonForm pageMetaData={pageMetaData} refCommonKey={refCommonKey} refCommon={refCommon} />
    </ContentContainer>
  )
}
