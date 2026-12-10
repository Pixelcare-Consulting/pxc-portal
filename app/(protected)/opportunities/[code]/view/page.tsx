import { notFound } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getOpportunityByCode } from '@/actions/opportunity'
import { getCurrentDbCode } from '@/lib/sap/access'
import ContentContainer from '@/app/(protected)/_components/content-container'
import ViewOpportunity from './_components/view-opportunity'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'

export default async function OpportunityViewPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const [opportunity, currentUserWithAbility] = await Promise.all([
    getCurrentDbCode().then((dbCode) => getOpportunityByCode(dbCode, parseInt(code))),
    getCurrentUserWithAbility()
  ])

  if (!opportunity) notFound()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.OPPORTUNITIES)

  return (
    <ContentContainer>
      <ViewOpportunity opportunity={opportunity} currentUserCode={currentUserWithAbility?.userCode ?? null} />
    </ContentContainer>
  )
}
