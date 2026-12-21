'use client'

import { useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'

import { LeadWithInclude } from '@/actions/lead'
import { OpportunityRow } from '@/actions/opportunity'
import Header from '@/components/header'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import RelationLink from '@/components/relation-link'
import CanView from '@/components/rbac/can-view'
import { DEFAULT_TAB } from '@/constants/common'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { handleTabChange } from '@/lib/event-handler'
import LeadOverviewTab from './tabs/lead-overview-tab'
import LeadOpportunitiesTab from './tabs/lead-opportunities-tab'
import ContentWrapper from '@/components/content-wrapper'
import LeadStageUpdateTimeline from './lead-stage-update-timeline'

type ViewLeadProps = { lead: LeadWithInclude; opportunities: OpportunityRow[] }

export default function ViewLead({ lead, opportunities }: ViewLeadProps) {
  const TABS_TITLE = ['Overview', 'Stage Updates', 'Opportunities'] as const
  const TABS_CONTENT_VALUE = TABS_TITLE.map((_, index) => String(index))

  const router = useRouter()
  const searchParams = useSearchParams()

  const tabParam = searchParams.get('tab')
  const activeTab = tabParam && TABS_CONTENT_VALUE.includes(tabParam) ? tabParam : DEFAULT_TAB

  const isConverted = !!lead.convertedAt

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Leads' description='Manage and track your leads effectively'>
        <div className='ml-auto flex items-center gap-2'>
          {lead.cardCode &&
            (isConverted ? (
              <RelationLink href={`/business-partners/${encodeURIComponent(lead.cardCode)}/view`}>
                <Badge variant='green'>Customer · {lead.cardCode}</Badge>
              </RelationLink>
            ) : (
              <Badge variant='secondary'>SAP Lead · {lead.cardCode}</Badge>
            ))}

          <TooltipWrapper label='Back'>
            <Button type='button' variant='outline' onClick={() => router.push('/leads')}>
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
              <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                <DropdownMenuItem onClick={() => router.push('/leads/add')}>
                  <Icons.plus /> Add
                </DropdownMenuItem>
              </CanView>

              {/* //* a converted lead can only be viewed */}
              {!isConverted && (
                <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                  <DropdownMenuItem onClick={() => router.push(`/leads/${lead.code}`)}>
                    <Icons.pencil /> Edit
                  </DropdownMenuItem>
                </CanView>
              )}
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
          <LeadOverviewTab lead={lead} opportunities={opportunities} />
        </TabsContent>

        <TabsContent value='1' className='min-h-0 flex-1'>
          <ContentWrapper className='h-full'>
            <div className='flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4 p-4'>
              <LeadStageUpdateTimeline lead={lead} />
            </div>
          </ContentWrapper>
        </TabsContent>

        <TabsContent value='2' className='min-h-0 flex-1'>
          <LeadOpportunitiesTab opportunities={opportunities} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
