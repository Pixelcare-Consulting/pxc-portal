'use client'

import { useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'

import { getRefCommonByCode } from '@/actions/references'
import Header from '@/components/header'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import CanView from '@/components/rbac/can-view'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { REF_COMMON_MAPPING } from '@/constants/references'
import { RefCommonKey } from '@/types/references'
import { DEFAULT_TAB } from '@/constants/common'
import { handleTabChange } from '@/lib/event-handler'
import RefCommonOverviewTab from './tabs/ref-common-overview-tab'

type ViewRefCommonProps = {
  refCommonKey: RefCommonKey
  refCommon: NonNullable<Awaited<ReturnType<typeof getRefCommonByCode>>>
}

export default function ViewRefCommon({ refCommonKey, refCommon }: ViewRefCommonProps) {
  const REF_COMMON_OBJ = REF_COMMON_MAPPING[refCommonKey]
  const TABS_TITLE = ['Overview'] as const
  const TABS_CONTENT_VALUE = TABS_TITLE.map((_, index) => String(index))

  const router = useRouter()
  const searchParams = useSearchParams()

  const tabParam = searchParams.get('tab')
  const activeTab = tabParam && TABS_CONTENT_VALUE.includes(tabParam) ? tabParam : DEFAULT_TAB

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title={REF_COMMON_OBJ.title} description={REF_COMMON_OBJ.description}>
        <div className='ml-auto flex items-center gap-2'>
          <TooltipWrapper label='Back'>
            <Button type='button' variant='outline' onClick={() => router.push(REF_COMMON_OBJ.url)}>
              <Icons.arrowLeft /> Back
            </Button>
          </TooltipWrapper>

          <DropdownMenu>
            <TooltipWrapper label='More Options'>
              <DropdownMenuTrigger asChild>
                <Button variant='ghost' size='icon-lg'>
                  <Icons.ellipsisVertical />
                </Button>
              </DropdownMenuTrigger>
            </TooltipWrapper>

            <DropdownMenuContent className='w-auto min-w-20' align='end'>
              <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                <DropdownMenuItem onClick={() => router.push(`${REF_COMMON_OBJ.url}/add`)}>
                  <Icons.plus /> Add
                </DropdownMenuItem>
              </CanView>

              <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                <DropdownMenuItem onClick={() => router.push(`${REF_COMMON_OBJ.url}/${refCommon.code}`)}>
                  <Icons.pencil /> Edit
                </DropdownMenuItem>
              </CanView>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </Header>

      <Tabs
        value={activeTab}
        onValueChange={(value) => handleTabChange(searchParams, value)}
        className='flex min-h-0 w-full flex-1 flex-col'
      >
        <ScrollArea className='w-full shrink-0 pb-2.5 **:data-[orientation=vertical]:hidden' type='auto'>
          <TabsList className='w-max'>
            {TABS_TITLE.map((title, index) => (
              <TabsTrigger key={title} value={String(index)} className='shrink-0'>
                {title}
              </TabsTrigger>
            ))}
          </TabsList>
        </ScrollArea>

        <TabsContent value='0' className='min-h-0 flex-1'>
          <RefCommonOverviewTab refCommonObj={REF_COMMON_OBJ} refCommon={refCommon} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
