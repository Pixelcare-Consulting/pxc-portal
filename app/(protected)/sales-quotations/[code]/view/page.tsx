import { notFound } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getViewableReports } from '@/actions/report'
import { getOwnerName, getQuotationSeriesName, getSalesQuotationByDocEntry, getSalesQuotationLookups } from '@/actions/sales-quotation'
import { getBpDefaults } from '@/actions/business-partner'
import { getCurrentDbCode } from '@/lib/sap/access'
import { authorizePage } from '@/lib/authorization'
import { isSapUnreachable } from '@/lib/sap/utils'
import SapUnreachable from '@/components/sap-unreachable'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import ContentContainer from '@/app/(protected)/_components/content-container'
import ViewSalesQuotation from './_components/view-sales-quotation'

export default async function SalesQuotationViewPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const docEntry = Number(code)
  if (!Number.isInteger(docEntry) || docEntry < 1) notFound()

  const dbCode = await getCurrentDbCode()

  const [result, lookups, currentUserWithAbility] = await Promise.all([
    getSalesQuotationByDocEntry(dbCode, docEntry),
    dbCode ? getSalesQuotationLookups(dbCode) : null,
    getCurrentUserWithAbility()
  ])

  //* check authorization for view
  authorizePage(currentUserWithAbility?.ability, PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.SALES_QUOTATIONS)

  if (!result || (!result.ok && result.status === 404)) notFound()

  //* sap not answering gets a retry screen instead of the error page
  if (!result.ok && isSapUnreachable(result)) {
    return (
      <ContentContainer>
        <SapUnreachable backUrl='/sales-quotations' />
      </ContentContainer>
    )
  }

  //* any other sap failure goes to the error page
  if (!result.ok) throw new Error(result.message)

  const quotation = result.data

  const [ownerName, seriesName, bp, reports] = await Promise.all([
    getOwnerName(dbCode, quotation.DocumentsOwner),
    getQuotationSeriesName(dbCode, quotation.Series),
    getBpDefaults(dbCode, quotation.CardCode),
    getViewableReports(currentUserWithAbility, 'SALES_QUOTATION')
  ])

  const contactName = bp?.contacts.find((c) => c.InternalCode === quotation.ContactPersonCode)?.Name ?? null

  return (
    <ContentContainer>
      <ViewSalesQuotation
        quotation={quotation}
        lookups={lookups}
        ownerName={ownerName}
        seriesName={seriesName}
        contactName={contactName}
        reports={reports}
        dbCode={dbCode}
      />
    </ContentContainer>
  )
}
