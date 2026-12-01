import { notFound } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getOpportunityByCode } from '@/actions/opportunity'
import { getCurrentDbCode } from '@/lib/sap/access'
import ContentContainer from '../../_components/content-container'
import OpportunityForm from '../_components/opportunity-form'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'

export default async function OpportunityPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const isAdd = code === 'add'

  const [opportunity, currentUserWithAbility] = await Promise.all([
    isAdd ? null : getCurrentDbCode().then((dbCode) => getOpportunityByCode(dbCode, parseInt(code))),
    getCurrentUserWithAbility()
  ])

  if (!isAdd && !opportunity) notFound()

  //* check authorization for create, edit
  const requiredAction = isAdd ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
  authorizePage(currentUserWithAbility?.ability, requiredAction, PERMISSIONS_CODES.OPPORTUNITIES)

  const pageMetaData = isAdd
    ? { title: 'Add Opportunity', description: 'Fill in the form to create a new opportunity.' }
    : { title: 'Edit Opportunity', description: "Edit the form to update this opportunity's information." }

  return (
    <ContentContainer>
      <OpportunityForm pageMetaData={pageMetaData} opportunity={opportunity} currentUserCode={currentUserWithAbility?.userCode ?? null} />
    </ContentContainer>
  )
}
