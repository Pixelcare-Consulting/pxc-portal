'use client'

import { useRouter, useSearchParams } from 'next/navigation'

import Header from '@/components/header'
import ContentWrapper from '@/components/content-wrapper'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { handleTabChange } from '@/lib/event-handler'
import { useIsMobile } from '@/hooks/use-mobile'
import { SETTING_KEYS, SETTING_REFERENCES_TAB, SETTING_TABS, SettingTabKey } from '@/constants/setting'
import { SettingValues } from '@/schema/setting'
import SettingsAppForm from './settings-app-form'
import SettingsSecurityForm from './settings-security-form'
import SettingsSigninForm from './settings-signin-form'
import SettingsThemeForm from './settings-theme-form'
import SettingsReferences from './settings-references'

type SettingsContentProps = { settings: SettingValues; canEdit: boolean; tabKeys: SettingTabKey[] }

export default function SettingsContent({ settings, canEdit, tabKeys }: SettingsContentProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const isMobile = useIsMobile()

  const tabs = SETTING_TABS.filter((tab) => tabKeys.includes(tab.key))

  //* an unknown or hidden tab falls back to the first one shown
  const tabParam = searchParams.get('tab')
  const activeTab = tabs.find((tab) => tab.key === tabParam)?.key ?? tabs[0].key

  const renderSection = (key: SettingTabKey) => {
    switch (key) {
      case SETTING_KEYS.APP:
        return <SettingsAppForm value={settings[SETTING_KEYS.APP]} canEdit={canEdit} />
      case SETTING_KEYS.SECURITY:
        return <SettingsSecurityForm value={settings[SETTING_KEYS.SECURITY]} canEdit={canEdit} />
      case SETTING_KEYS.SIGNIN:
        return <SettingsSigninForm value={settings[SETTING_KEYS.SIGNIN]} canEdit={canEdit} />
      case SETTING_KEYS.THEME:
        return <SettingsThemeForm value={settings[SETTING_KEYS.THEME]} canEdit={canEdit} />
      case SETTING_REFERENCES_TAB:
        return <SettingsReferences />
    }
  }

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Settings' description='Manage system-wide settings' />

      {/* //* tabs sit outside the card, flush with the header, a scrolling row on small screens */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => handleTabChange(router, searchParams, value)}
        orientation={isMobile ? 'horizontal' : 'vertical'}
        className='min-h-0 w-full flex-1 gap-3'
      >
        {isMobile ? (
          <ScrollArea className='w-full shrink-0 pb-2.5 **:data-[orientation=vertical]:hidden' type='auto'>
            <TabsList className='w-max'>
              {tabs.map((tab) => (
                <TabsTrigger key={tab.key} value={tab.key} className='shrink-0'>
                  <tab.icon /> {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </ScrollArea>
        ) : (
          <TabsList className='w-56 shrink-0 self-start'>
            {tabs.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key} className='px-2 py-1.5'>
                <tab.icon /> {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        )}

        {tabs.map((tab) => (
          <TabsContent key={tab.key} value={tab.key} className='flex min-h-0 min-w-0 flex-1'>
            <ContentWrapper className='overflow-hidden p-0'>
              <ScrollArea className='w-full' type='auto'>
                <div className='p-8'>{renderSection(tab.key)}</div>
              </ScrollArea>
            </ContentWrapper>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
