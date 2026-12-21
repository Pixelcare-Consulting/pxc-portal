'use client'

import { useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'

import { SalesOrderLookups } from '@/actions/sales-order'
import { SapOrder } from '@/types/sap'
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
import SalesOrderOverviewTab from './tabs/sales-order-overview-tab'
import SalesOrderLineItemsTab from './tabs/sales-order-line-items-tab'

const TABS_TITLE = ['Overview', 'Line Items'] as const
const TABS_CONTENT_VALUE = TABS_TITLE.map((_, index) => String(index))

type ViewSalesOrderProps = {
  order: SapOrder
  lookups: SalesOrderLookups | null
  ownerName: string
  seriesName: string | null
  contactName: string | null
  baseDocNos: Record<number, string>
}

export default function ViewSalesOrder({ order, lookups, ownerName, seriesName, contactName, baseDocNos }: ViewSalesOrderProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const tabParam = searchParams.get('tab')
  const activeTab = tabParam && TABS_CONTENT_VALUE.includes(tabParam) ? tabParam : DEFAULT_TAB

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Sales Orders' description='Manage the sales orders in SAP' badge={<SapLiveBadge />}>
        <div className='ml-auto flex flex-wrap items-center gap-2'>
          <TooltipWrapper label='Back'>
            <Button type='button' variant='outline' onClick={() => router.push('/sales-orders')}>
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
              <CanView subject={PERMISSIONS_CODES.SALES_ORDERS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                <DropdownMenuItem onClick={() => router.push('/sales-orders/add')}>
                  <Icons.plus /> Add
                </DropdownMenuItem>
              </CanView>

              {isDocumentOpen(order) && (
                <CanView subject={PERMISSIONS_CODES.SALES_ORDERS} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                  <DropdownMenuItem onClick={() => router.push(`/sales-orders/${order.DocEntry}`)}>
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
          <SalesOrderOverviewTab
            order={order}
            lookups={lookups}
            ownerName={ownerName}
            seriesName={seriesName}
            contactName={contactName}
            baseDocNos={baseDocNos}
          />
        </TabsContent>

        <TabsContent value='1' className='min-h-0 flex-1'>
          <SalesOrderLineItemsTab order={order} lookups={lookups} baseDocNos={baseDocNos} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
