'use client'

import { useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'

import { getOpportunityByCode } from '@/actions/opportunity'
import Header from '@/components/header'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import CanView from '@/components/rbac/can-view'
import { DEFAULT_TAB } from '@/constants/common'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { handleTabChange } from '@/lib/event-handler'
import OpportunityOverviewTab from './tabs/opportunity-overview-tab'
import ContentWrapper from '@/components/content-wrapper'
import OpportunityStageUpdateTimeline from './opportunity-stage-update-timeline'
import OpportunityActivityTimeline from './opportunity-activity-timeline'

export type OpportunityDetail = NonNullable<Awaited<ReturnType<typeof getOpportunityByCode>>>

type ViewOpportunityProps = { opportunity: OpportunityDetail; currentUserCode: number | null }

export default function ViewOpportunity({ opportunity, currentUserCode }: ViewOpportunityProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const canViewActivities = !!CanView({
    subject: PERMISSIONS_CODES.ACTIVITIES,
    action: PERMISSIONS_ALLOWED_ACTIONS.VIEW,
    isReturnBoolean: true
  })

  const TABS_TITLE = canViewActivities ? ['Overview', 'Stage Updates', 'Activities'] : ['Overview', 'Stage Updates']
  const TABS_CONTENT_VALUE = TABS_TITLE.map((_, index) => String(index))

  const tabParam = searchParams.get('tab')
  const activeTab = tabParam && TABS_CONTENT_VALUE.includes(tabParam) ? tabParam : DEFAULT_TAB

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Opportunities' description='Manage and track your opportunities effectively'>
        <div className='ml-auto flex items-center gap-2'>
          <TooltipWrapper label='Back'>
            <Button type='button' variant='outline' onClick={() => router.push('/opportunities')}>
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
              <CanView subject={PERMISSIONS_CODES.OPPORTUNITIES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                <DropdownMenuItem onClick={() => router.push('/opportunities/add')}>
                  <Icons.plus /> Add
                </DropdownMenuItem>
              </CanView>

              <CanView subject={PERMISSIONS_CODES.OPPORTUNITIES} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                <DropdownMenuItem onClick={() => router.push(`/opportunities/${opportunity.code}`)}>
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
          <OpportunityOverviewTab opportunity={opportunity} />
        </TabsContent>

        <TabsContent value='1' className='min-h-0 flex-1'>
          <ContentWrapper className='h-full'>
            <div className='flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4 p-4'>
              <OpportunityStageUpdateTimeline opportunity={opportunity} />
            </div>
          </ContentWrapper>
        </TabsContent>

        {canViewActivities && (
          <TabsContent value='2' className='min-h-0 flex-1'>
            <ContentWrapper className='h-full'>
              <div className='flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4'>
                <OpportunityActivityTimeline opportunity={opportunity} currentUserCode={currentUserCode} />
              </div>
            </ContentWrapper>
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}
