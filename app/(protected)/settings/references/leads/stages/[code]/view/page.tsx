import { notFound } from 'next/navigation'

import ContentContainer from '@/app/(protected)/_components/content-container'
import ViewRefLeadStage from './_components/view-ref-lead-stage'
import { getRefLeadStageByCode } from '@/actions/reference-lead-stage'
import { getCurrentUserWithAbility } from '@/actions/user'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'

export default async function RefLeadStageViewPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const [refLeadStage, currentUserWithAbility] = await Promise.all([getRefLeadStageByCode(code), getCurrentUserWithAbility()])

  if (!refLeadStage) notFound()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.REFERENCES)

  return (
    <ContentContainer>
      <ViewRefLeadStage refLeadStage={refLeadStage} />
    </ContentContainer>
  )
}
