'use client'

import { useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'

import { SalesQuotationLookups } from '@/actions/sales-quotation'
import { SapQuotation } from '@/types/sap'
import Header from '@/components/header'
import SapLiveBadge from '@/components/sap-live-badge'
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
import { isDocumentOpen } from '@/constants/sales-document'
import SalesQuotationOverviewTab from './tabs/sales-quotation-overview-tab'
import SalesQuotationLineItemsTab from './tabs/sales-quotation-line-items-tab'
import SalesQuotationReportTab from './tabs/sales-quotation-report-tab'
import { ReportListItem } from '@/actions/report'
import { ReportPicker } from '@/components/report/module-report-viewer'
import { useModuleReport } from '@/hooks/use-module-report'

const REPORT_TAB = '2'

type ViewSalesQuotationProps = {
  quotation: SapQuotation
  lookups: SalesQuotationLookups | null
  ownerName: string
  seriesName: string | null
  contactName: string | null
  reports: ReportListItem[]
  dbCode: string | null
}

export default function ViewSalesQuotation({
  quotation,
  lookups,
  ownerName,
  seriesName,
  contactName,
  reports,
  dbCode
}: ViewSalesQuotationProps) {
  const isReportingDisabled = process.env.NEXT_PUBLIC_DISABLE_REPORTING === 'true'

  const TABS_TITLE = isReportingDisabled ? (['Overview', 'Line Items'] as const) : (['Overview', 'Line Items', 'Report'] as const)
  const TABS_CONTENT_VALUE = TABS_TITLE.map((_, index) => String(index))

  const router = useRouter()
  const searchParams = useSearchParams()

  const tabParam = searchParams.get('tab')
  const activeTab = tabParam && TABS_CONTENT_VALUE.includes(tabParam) ? tabParam : DEFAULT_TAB

  const isReportTab = !isReportingDisabled && activeTab === REPORT_TAB

  //* loads the report only once its tab is opened
  const report = useModuleReport(reports, isReportTab)

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Sales Quotations' description='Manage the sales quotations in SAP' badge={<SapLiveBadge />}>
        <div className='ml-auto flex flex-wrap items-center gap-2'>
          {isReportTab && reports.length > 0 && <ReportPicker reports={reports} report={report} />}

          <TooltipWrapper label='Back'>
            <Button type='button' variant='outline' onClick={() => router.push('/sales-quotations')}>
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
              <CanView subject={PERMISSIONS_CODES.SALES_QUOTATIONS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                <DropdownMenuItem onClick={() => router.push('/sales-quotations/add')}>
                  <Icons.plus /> Add
                </DropdownMenuItem>
              </CanView>

              {isDocumentOpen(quotation) && (
                <CanView subject={PERMISSIONS_CODES.SALES_QUOTATIONS} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                  <DropdownMenuItem onClick={() => router.push(`/sales-quotations/${quotation.DocEntry}`)}>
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
          <SalesQuotationOverviewTab
            quotation={quotation}
            lookups={lookups}
            ownerName={ownerName}
            seriesName={seriesName}
            contactName={contactName}
          />
        </TabsContent>

        <TabsContent value='1' className='min-h-0 flex-1'>
          <SalesQuotationLineItemsTab quotation={quotation} lookups={lookups} />
        </TabsContent>

        {!isReportingDisabled && (
          <TabsContent value={REPORT_TAB} className='flex min-h-0 flex-1 flex-col'>
            <SalesQuotationReportTab quotation={quotation} reports={reports} report={report} dbCode={dbCode} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}
