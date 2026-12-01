import { notFound } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getLeadByCode } from '@/actions/lead'
import { getOpportunitiesByLeadCode } from '@/actions/opportunity'
import { getCurrentDbCode } from '@/lib/sap/access'
import ContentContainer from '@/app/(protected)/_components/content-container'
import ViewLead from './_components/view-lead'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'

export default async function LeadViewPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const leadCode = parseInt(code)

  const dbCode = await getCurrentDbCode()

  const [lead, opportunities, currentUserWithAbility] = await Promise.all([
    getLeadByCode(dbCode, leadCode),
    getOpportunitiesByLeadCode(dbCode, leadCode),
    getCurrentUserWithAbility()
  ])

  if (!lead) notFound()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.LEADS)

  return (
    <ContentContainer>
      <ViewLead lead={lead} opportunities={opportunities} />
    </ContentContainer>
  )
}
