import { notFound } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getActivityByCode } from '@/actions/activity'
import { getCurrentDbCode } from '@/lib/sap/access'
import { authorizePage } from '@/lib/authorization'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import ContentContainer from '../../_components/content-container'
import ActivityPageForm from '../_components/activity-page-form'

type ActivityPageProps = { params: Promise<{ code: string }>; searchParams: Promise<{ type?: string }> }

export default async function ActivityPage({ params, searchParams }: ActivityPageProps) {
  const [{ code }, { type: typeParam }] = await Promise.all([params, searchParams])

  const isAdd = code === 'add'

  const [currentUserWithAbility, dbCode] = await Promise.all([getCurrentUserWithAbility(), getCurrentDbCode()])

  const activity =
    isAdd || !currentUserWithAbility || !dbCode ? null : await getActivityByCode(dbCode, currentUserWithAbility, parseInt(code))

  if (!isAdd && !activity) notFound()

  //* check authorization for create, edit
  const requiredAction = isAdd ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
  authorizePage(currentUserWithAbility?.ability, requiredAction, PERMISSIONS_CODES.ACTIVITIES)

  //* the add menu picks the type, a deleted one is restored before editing
  if (activity?.deletedAt) notFound()

  const type = activity ? activity.type : typeParam === 'event' ? 'EVENT' : 'TASK'
  const label = type === 'TASK' ? 'Task' : 'Event'

  const pageMetaData = isAdd
    ? { title: `Add ${label}`, description: `Fill in the form to log a new ${label.toLowerCase()}.` }
    : { title: `Edit ${label}`, description: `Edit the form to update this ${label.toLowerCase()}.` }

  return (
    <ContentContainer>
      <ActivityPageForm
        pageMetaData={pageMetaData}
        type={type}
        activity={activity}
        currentUserCode={currentUserWithAbility?.userCode ?? null}
      />
    </ContentContainer>
  )
}
