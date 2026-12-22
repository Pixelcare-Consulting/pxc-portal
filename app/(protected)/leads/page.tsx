import { getCurrentUserWithAbility } from '@/actions/user'
import { getRefCommonOptions } from '@/actions/references'
import { getRefLeadStageOptions } from '@/actions/reference-lead-stage'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'
import ContentContainer from '../_components/content-container'
import LeadContent from './_components/lead-content'

export default async function LeadsPage() {
  const [currentUserWithAbility, stageOptions, sourceOptions, priorityOptions, industryOptions] = await Promise.all([
    getCurrentUserWithAbility(),
    getRefLeadStageOptions(),
    getRefCommonOptions('RefSource'),
    getRefCommonOptions('RefPriority'),
    getRefCommonOptions('RefIndustry')
  ])

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.LEADS)

  return (
    <ContentContainer>
      <LeadContent options={{ stage: stageOptions, source: sourceOptions, priority: priorityOptions, industry: industryOptions }} />
    </ContentContainer>
  )
}
