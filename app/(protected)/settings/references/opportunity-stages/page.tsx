import ContentContainer from '@/app/(protected)/_components/content-container'
import RefOpportunityStageContent from './_components/ref-opportunity-stage-content'
import { getCurrentUserWithAbility } from '@/actions/user'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'

export default async function RefOpportunityStagesPage() {
  const currentUserWithAbility = await getCurrentUserWithAbility()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.REFERENCES)

  return (
    <ContentContainer>
      <RefOpportunityStageContent />
    </ContentContainer>
  )
}
