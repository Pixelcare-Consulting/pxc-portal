import { redirect } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getSettings, redactSettings } from '@/lib/setting'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { SETTING_TABS } from '@/constants/setting'
import { UNAUTHORIZED_ROUTE } from '@/constants/common'
import ContentContainer from '../_components/content-container'
import SettingsContent from './_components/settings-content'

export default async function SettingsPage() {
  const [settings, currentUserWithAbility] = await Promise.all([getSettings(), getCurrentUserWithAbility()])
  const ability = currentUserWithAbility?.ability

  //* hand rolled, authorizePage takes one subject and a tab can need either
  const tabKeys = SETTING_TABS.filter((tab) => ability?.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, tab.subject)).map((tab) => tab.key)

  if (tabKeys.length === 0) redirect(UNAUTHORIZED_ROUTE)

  const canEdit = !!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.SETTINGS)

  //* redacted here, so the default password never reaches a viewer's browser
  return (
    <ContentContainer>
      <SettingsContent settings={redactSettings(settings, canEdit)} canEdit={canEdit} tabKeys={tabKeys} />
    </ContentContainer>
  )
}
