import { notFound } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getActivityByCode } from '@/actions/activity'
import { getCurrentDbCode } from '@/lib/sap/access'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import ContentContainer from '../../../_components/content-container'
import ViewActivity from './_components/view-activity'

export default async function ActivityViewPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const [currentUserWithAbility, dbCode] = await Promise.all([getCurrentUserWithAbility(), getCurrentDbCode()])

  const activity = currentUserWithAbility && dbCode ? await getActivityByCode(dbCode, currentUserWithAbility, parseInt(code)) : null

  if (!activity) notFound()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.ACTIVITIES)

  return (
    <ContentContainer>
      <ViewActivity activity={activity} currentUserCode={currentUserWithAbility?.userCode ?? null} />
    </ContentContainer>
  )
}
