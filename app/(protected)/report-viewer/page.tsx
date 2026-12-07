import { getViewableReports } from '@/actions/report'
import { getCurrentUserWithAbility } from '@/actions/user'
import { getCurrentDbCode } from '@/lib/sap/access'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import UnderDevelopment from '@/components/under-development'
import ContentContainer from '../_components/content-container'
import ReportViewerContent from './_components/report-viewer-content'

export default async function ReportViewerPage() {
  const [currentUserWithAbility, dbCode] = await Promise.all([getCurrentUserWithAbility(), getCurrentDbCode()])

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.REPORT_VIEWER)

  if (process.env.NEXT_PUBLIC_DISABLE_REPORTING === 'true') {
    return (
      <ContentContainer>
        <UnderDevelopment className='h-full' />
      </ContentContainer>
    )
  }

  const reports = await getViewableReports(currentUserWithAbility, 'STANDALONE')

  return (
    <ContentContainer>
      <ReportViewerContent reports={reports} dbCode={dbCode} />
    </ContentContainer>
  )
}
