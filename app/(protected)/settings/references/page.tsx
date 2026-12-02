import { redirect } from 'next/navigation'

import { SETTING_REFERENCES_TAB } from '@/constants/setting'

//* the cards live on the settings page, this keeps back links and old bookmarks working
export default function RefsPage() {
  redirect(`/settings?tab=${SETTING_REFERENCES_TAB}`)
}
