import { notFound } from 'next/navigation'

import ContentContainer from '@/app/(protected)/_components/content-container'
import ViewRefOpportunityStage from './_components/view-ref-opportunity-stage'
import { getRefOpportunityStageByCode } from '@/actions/reference-opportunity-stage'
import { getCurrentUserWithAbility } from '@/actions/user'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'

export default async function RefOpportunityStageViewPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const [refOpportunityStage, currentUserWithAbility] = await Promise.all([getRefOpportunityStageByCode(code), getCurrentUserWithAbility()])

  if (!refOpportunityStage) notFound()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.REFERENCES)

  return (
    <ContentContainer>
      <ViewRefOpportunityStage refOpportunityStage={refOpportunityStage} />
    </ContentContainer>
  )
}
