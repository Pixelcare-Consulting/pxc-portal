import { notFound } from 'next/navigation'

import ContentContainer from '@/app/(protected)/_components/content-container'
import RefLeadStageForm from '../_components/ref-lead-stage-form'
import { getRefLeadStageByCode } from '@/actions/reference-lead-stage'
import { getCurrentUserWithAbility } from '@/actions/user'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'

export default async function RefLeadStagePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const isAdd = code === 'add'

  const [refLeadStage, currentUserWithAbility] = await Promise.all([
    isAdd ? null : getRefLeadStageByCode(code),
    getCurrentUserWithAbility()
  ])

  if (!isAdd && !refLeadStage) notFound()

  //* check authorization for create, edit
  const requiredAction = isAdd ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
  authorizePage(currentUserWithAbility?.ability, requiredAction, PERMISSIONS_CODES.REFERENCES)

  const pageMetaData = isAdd
    ? { title: 'Add Stage', description: 'Fill in the form to create a new lead stage.' }
    : { title: 'Edit Stage', description: "Edit the form to update this lead stage's information." }

  return (
    <ContentContainer>
      <RefLeadStageForm pageMetaData={pageMetaData} refLeadStage={refLeadStage} />
    </ContentContainer>
  )
}
