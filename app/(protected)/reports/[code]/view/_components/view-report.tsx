'use client'

import { useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'

import { getReportByCode } from '@/actions/report'
import Header from '@/components/header'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { DEFAULT_TAB } from '@/constants/common'
import { handleTabChange } from '@/lib/event-handler'
import CanView from '@/components/rbac/can-view'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { getAddReportUrl } from '@/constants/report'
import ReportOverviewTab from './tabs/report-overview-tab'
import ReportViewerTab from './tabs/report-viewer-tab'

type ViewReportProps = { report: NonNullable<Awaited<ReturnType<typeof getReportByCode>>>; dbCode: string | null }

export default function ViewReport({ report, dbCode }: ViewReportProps) {
  const isReportingDisabled = process.env.NEXT_PUBLIC_DISABLE_REPORTING === 'true'

  const TABS_TITLE = isReportingDisabled ? (['Overview'] as const) : (['Overview', 'Viewer'] as const)
  const TABS_CONTENT_VALUE = TABS_TITLE.map((_, index) => String(index))

  const router = useRouter()
  const searchParams = useSearchParams()

  const tabParam = searchParams.get('tab')
  const activeTab = tabParam && TABS_CONTENT_VALUE.includes(tabParam) ? tabParam : DEFAULT_TAB

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Reports' description='Design the reports and pick the one each page opens'>
        <div className='ml-auto flex items-center gap-2'>
          <TooltipWrapper label='Back'>
            <Button type='button' variant='outline' onClick={() => router.push('/reports')}>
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
              <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                <DropdownMenuItem onClick={() => router.push(getAddReportUrl('DASHBOARD'))}>
                  <Icons.plus /> Add Dashboard
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push(getAddReportUrl('PAGINATED'))}>
                  <Icons.plus /> Add Paginated
                </DropdownMenuItem>
              </CanView>

              <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                <DropdownMenuItem onClick={() => router.push(`/reports/${report.code}`)}>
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
          <ReportOverviewTab report={report} />
        </TabsContent>

        {!isReportingDisabled && (
          <TabsContent value='1' className='flex min-h-0 flex-1 flex-col'>
            <ReportViewerTab report={report} dbCode={dbCode} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}
