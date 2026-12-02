'use client'

import Link from 'next/link'
import { useContext, useMemo, useState } from 'react'

import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail
} from '@/components/ui/sidebar'
import { MENU_GROUPS } from '@/constants/config'
import { SETTINGS_APP_MARK_URL } from '@/constants/setting'
import { AppSidebarContent } from './app-sidebar-content'
import { AbilityContext } from '@/contexts/ability'
import { filterMenuGroupsByAbility } from '@/lib/config'
import { useAppSettings } from '@/hooks/use-app-settings'
import { cn } from '@/lib/utils'

export default function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const ability = useContext(AbilityContext)
  const appSettings = useAppSettings()

  const [brokenMarkId, setBrokenMarkId] = useState<string | null>(null)

  //* the filtered menu groups come straight from the ability, no effect or state needed
  const menuGroups = useMemo(() => {
    if (!ability) return []
    return filterMenuGroupsByAbility(MENU_GROUPS, ability)
  }, [ability])

  //* no mark, or one that fails to load, shows only the text
  const hasMark = !!appSettings.markId && brokenMarkId !== appSettings.markId

  return (
    <Sidebar {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size='lg'
              //* grows with a wrapped subtitle, back to the icon size when collapsed
              className={cn(
                'h-auto min-h-12 py-2 group-data-[collapsible=icon]:h-12!',
                hasMark && 'group-data-[collapsible=icon]:justify-center'
              )}
              asChild
            >
              <Link href=''>
                {hasMark && (
                  <div className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-white transition-[width,height] duration-200 ease-linear group-data-[collapsible=icon]:size-8'>
                    {/* //* key and version reset the image when a new mark is saved */}
                    <img
                      key={appSettings.markId}
                      src={`${SETTINGS_APP_MARK_URL}?v=${appSettings.markId}`}
                      alt={appSettings.fullName}
                      className='size-6 object-contain'
                      //! an image that failed before hydration never fires onError, so check it on mount too
                      ref={(img) => {
                        if (img?.complete && img.naturalWidth === 0) setBrokenMarkId(appSettings.markId)
                      }}
                      onError={() => setBrokenMarkId(appSettings.markId)}
                    />
                  </div>
                )}
                <div className='flex min-w-0 flex-col overflow-hidden leading-tight transition-[width,opacity] duration-200 ease-linear group-data-[collapsible=icon]:w-0 group-data-[collapsible=icon]:opacity-0'>
                  <span className='truncate text-sm font-semibold'>{appSettings.name}</span>
                  <span className='text-xs wrap-break-word opacity-65'>{appSettings.sidebarSubtitle}</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {menuGroups.map((mg, i) => (
          <AppSidebarContent key={`${mg.title}-${i}`} {...mg} />
        ))}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  )
}
