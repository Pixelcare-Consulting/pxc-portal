import { notFound, redirect } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getLeadByCode } from '@/actions/lead'
import { getCurrentDbCode } from '@/lib/sap/access'
import ContentContainer from '../../_components/content-container'
import LeadForm from '../_components/lead-form'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'

export default async function LeadPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const isAdd = code === 'add'

  const [lead, currentUserWithAbility] = await Promise.all([
    isAdd ? null : getCurrentDbCode().then((dbCode) => getLeadByCode(dbCode, parseInt(code))),
    getCurrentUserWithAbility()
  ])

  if (!isAdd && !lead) notFound()

  //* check authorization for create, edit
  const requiredAction = isAdd ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
  authorizePage(currentUserWithAbility?.ability, requiredAction, PERMISSIONS_CODES.LEADS)

  //* a converted lead is read-only
  if (lead?.convertedAt) redirect(`/leads/${lead.code}/view`)

  const pageMetaData = isAdd
    ? { title: 'Add Lead', description: 'Fill in the form to create a new lead. It is also created in SAP as a lead.' }
    : { title: 'Edit Lead', description: "Edit the form to update this lead's information." }

  return (
    <ContentContainer>
      <LeadForm pageMetaData={pageMetaData} lead={lead} currentUserCode={currentUserWithAbility?.userCode ?? null} />
    </ContentContainer>
  )
}
