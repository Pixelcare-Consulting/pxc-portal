import { notFound } from 'next/navigation'

import ContentContainer from '@/app/(protected)/_components/content-container'
import RefOpportunityStageForm from '../_components/ref-opportunity-stage-form'
import { getRefOpportunityStageByCode } from '@/actions/reference-opportunity-stage'
import { getCurrentUserWithAbility } from '@/actions/user'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'

export default async function RefOpportunityStagePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const isAdd = code === 'add'

  const [refOpportunityStage, currentUserWithAbility] = await Promise.all([
    isAdd ? null : getRefOpportunityStageByCode(code),
    getCurrentUserWithAbility()
  ])

  if (!isAdd && !refOpportunityStage) notFound()

  //* check authorization for create, edit
  const requiredAction = isAdd ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
  authorizePage(currentUserWithAbility?.ability, requiredAction, PERMISSIONS_CODES.REFERENCES)

  const pageMetaData = isAdd
    ? { title: 'Add Stage', description: 'Fill in the form to create a new opportunity stage.' }
    : { title: 'Edit Stage', description: "Edit the form to update this opportunity stage's information." }

  return (
    <ContentContainer>
      <RefOpportunityStageForm pageMetaData={pageMetaData} refOpportunityStage={refOpportunityStage} />
    </ContentContainer>
  )
}
