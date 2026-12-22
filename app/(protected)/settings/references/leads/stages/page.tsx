import ContentContainer from '@/app/(protected)/_components/content-container'
import RefLeadStageContent from './_components/ref-lead-stage-content'
import { getCurrentUserWithAbility } from '@/actions/user'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'

export default async function RefLeadStagesPage() {
  const currentUserWithAbility = await getCurrentUserWithAbility()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.REFERENCES)

  return (
    <ContentContainer>
      <RefLeadStageContent />
    </ContentContainer>
  )
}
