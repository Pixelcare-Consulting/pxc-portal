import { getCurrentUserWithAbility } from '@/actions/user'
import { getRefOpportunityStageOptions } from '@/actions/reference-opportunity-stage'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'
import ContentContainer from '../_components/content-container'
import OpportunityContent from './_components/opportunity-content'

export default async function OpportunitiesPage() {
  const [currentUserWithAbility, stageOptions] = await Promise.all([getCurrentUserWithAbility(), getRefOpportunityStageOptions()])

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.OPPORTUNITIES)

  return (
    <ContentContainer>
      <OpportunityContent stageOptions={stageOptions} />
    </ContentContainer>
  )
}
