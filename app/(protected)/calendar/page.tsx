import { getCurrentUserWithAbility } from '@/actions/user'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { authorizePage } from '@/lib/authorization'
import ContentContainer from '../_components/content-container'
import CalendarContent from './_components/calendar-content'

export default async function CalendarPage() {
  const currentUserWithAbility = await getCurrentUserWithAbility()

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.CALENDAR)

  return (
    <ContentContainer className='flex min-h-0 flex-col overflow-hidden'>
      <CalendarContent />
    </ContentContainer>
  )
}
