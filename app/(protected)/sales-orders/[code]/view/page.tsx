import { notFound } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getOwnerName } from '@/actions/sales-quotation'
import { getBaseQuotationNos, getOrderSeriesName, getSalesOrderByDocEntry, getSalesOrderLookups } from '@/actions/sales-order'
import { getBpDefaults } from '@/actions/business-partner'
import { getCurrentDbCode } from '@/lib/sap/access'
import { authorizePage } from '@/lib/authorization'
import { isSapUnreachable } from '@/lib/sap/utils'
import SapUnreachable from '@/components/sap-unreachable'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { QUOTATION_OBJECT_CODE } from '@/constants/sales-quotation'
import ContentContainer from '@/app/(protected)/_components/content-container'
import ViewSalesOrder from './_components/view-sales-order'

export default async function SalesOrderViewPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const docEntry = Number(code)
  if (!Number.isInteger(docEntry) || docEntry < 1) notFound()

  const dbCode = await getCurrentDbCode()

  const [result, lookups, currentUserWithAbility] = await Promise.all([
    getSalesOrderByDocEntry(dbCode, docEntry),
    dbCode ? getSalesOrderLookups(dbCode) : null,
    getCurrentUserWithAbility()
  ])

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.SALES_ORDERS)

  if (!result || (!result.ok && result.status === 404)) notFound()

  //* sap not answering gets a retry screen instead of the error page
  if (!result.ok && isSapUnreachable(result)) {
    return (
      <ContentContainer>
        <SapUnreachable backUrl='/sales-orders' />
      </ContentContainer>
    )
  }

  //* any other sap failure goes to the error page
  if (!result.ok) throw new Error(result.message)

  const order = result.data

  const baseEntries = order.DocumentLines.flatMap((line) =>
    line.BaseType === Number(QUOTATION_OBJECT_CODE) && line.BaseEntry ? [line.BaseEntry] : []
  )

  const [ownerName, seriesName, bp, baseDocNos] = await Promise.all([
    getOwnerName(dbCode, order.DocumentsOwner),
    getOrderSeriesName(dbCode, order.Series),
    getBpDefaults(dbCode, order.CardCode),
    getBaseQuotationNos(dbCode, baseEntries)
  ])

  const contactName = bp?.contacts.find((c) => c.InternalCode === order.ContactPersonCode)?.Name ?? null

  return (
    <ContentContainer>
      <ViewSalesOrder
        order={order}
        lookups={lookups}
        ownerName={ownerName}
        seriesName={seriesName}
        contactName={contactName}
        baseDocNos={baseDocNos}
      />
    </ContentContainer>
  )
}
