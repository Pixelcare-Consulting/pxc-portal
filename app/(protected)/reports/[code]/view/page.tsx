import { notFound } from 'next/navigation'

import { getReportByCode } from '@/actions/report'
import { getCurrentUserWithAbility } from '@/actions/user'
import { getCurrentDbCode } from '@/lib/sap/access'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import ContentContainer from '@/app/(protected)/_components/content-container'
import ViewReport from './_components/view-report'

export default async function ReportViewPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const [report, currentUserWithAbility, dbCode] = await Promise.all([
    getReportByCode(parseInt(code)),
    getCurrentUserWithAbility(),
    getCurrentDbCode()
  ])

  if (!report) notFound()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.REPORTS)

  return (
    <ContentContainer>
      <ViewReport report={report} dbCode={dbCode} />
    </ContentContainer>
  )
}
