import { getCurrentUserWithAbility } from '@/actions/user'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { SUPER_USER_ROLE_KEY } from '@/constants/role'
import { authorizePage } from '@/lib/authorization'
import ContentContainer from '../_components/content-container'
import ActivityContent from './_components/activity-content'

export default async function ActivitiesPage() {
  const currentUserWithAbility = await getCurrentUserWithAbility()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.ACTIVITIES)

  return (
    <ContentContainer>
      <ActivityContent
        currentUserCode={currentUserWithAbility?.userCode ?? null}
        isSuperUser={currentUserWithAbility?.roleKey === SUPER_USER_ROLE_KEY}
      />
    </ContentContainer>
  )
}
