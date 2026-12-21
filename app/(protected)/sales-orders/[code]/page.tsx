import { notFound, redirect } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getCurrentOwner, getOwnerName, getQuotationSeriesName, getSalesQuotationByDocEntry } from '@/actions/sales-quotation'
import { getBaseQuotationNos, getOrderSeriesName, getSalesOrderByDocEntry } from '@/actions/sales-order'
import { getCurrentDbCode } from '@/lib/sap/access'
import { authorizePage } from '@/lib/authorization'
import { isSapUnreachable } from '@/lib/sap/utils'
import SapUnreachable from '@/components/sap-unreachable'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { formatDocNo, isDocumentOpen } from '@/constants/sales-document'
import { QUOTATION_OBJECT_CODE } from '@/constants/sales-quotation'
import { SUPER_USER_ROLE_KEY } from '@/constants/role'
import db from '@/lib/db'
import ContentContainer from '../../_components/content-container'
import SalesOrderForm from '../_components/sales-order-form'

type SalesOrderPageProps = { params: Promise<{ code: string }>; searchParams: Promise<{ quotation?: string }> }

export default async function SalesOrderPage({ params, searchParams }: SalesOrderPageProps) {
  const [{ code }, { quotation }] = await Promise.all([params, searchParams])

  const isAdd = code === 'add'
  const docEntry = Number(code)

  //* copy to sales order passes the quotation's doc entry
  const quotationEntry = isAdd && quotation ? Number(quotation) : null

  if (!isAdd && (!Number.isInteger(docEntry) || docEntry < 1)) notFound()
  if (quotationEntry !== null && (!Number.isInteger(quotationEntry) || quotationEntry < 1)) notFound()

  const [dbCode, currentUserWithAbility] = await Promise.all([getCurrentDbCode(), getCurrentUserWithAbility()])

  //* check authorization for create, edit
  const requiredAction = isAdd ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
  authorizePage(currentUserWithAbility?.ability, requiredAction, PERMISSIONS_CODES.SALES_ORDERS)

  const [result, quotationResult, currentOwner, database] = await Promise.all([
    isAdd ? null : getSalesOrderByDocEntry(dbCode, docEntry),
    quotationEntry ? getSalesQuotationByDocEntry(dbCode, quotationEntry) : null,
    isAdd ? getCurrentOwner(dbCode, currentUserWithAbility?.userCode) : null,
    dbCode ? db.sapDatabase.findUnique({ where: { dbCode }, select: { name: true } }) : null
  ])

  //* an admin picks the owner, everyone else is set from their employee profile
  const isAdmin = currentUserWithAbility?.roleKey === SUPER_USER_ROLE_KEY

  if (!isAdd && (!result || (!result.ok && result.status === 404))) notFound()
  if (quotationEntry && (!quotationResult || (!quotationResult.ok && quotationResult.status === 404))) notFound()

  //* sap not answering gets a retry screen instead of the error page
  const failed = [result, quotationResult].find((r) => r && !r.ok)
  if (failed && !failed.ok && isSapUnreachable(failed)) {
    return (
      <ContentContainer>
        <SapUnreachable backUrl='/sales-orders' />
      </ContentContainer>
    )
  }

  //* any other sap failure goes to the error page instead of an empty form
  if (failed && !failed.ok) throw new Error(failed.message)

  const salesOrder = result?.ok ? result.data : null
  const baseQuotation = quotationResult?.ok ? quotationResult.data : null

  //* closed and cancelled ones are read only
  if (salesOrder && !isDocumentOpen(salesOrder)) redirect(`/sales-orders/${salesOrder.DocEntry}/view`)

  //* only an open quotation can be copied, the list hides the action for the rest
  if (baseQuotation && !isDocumentOpen(baseQuotation)) notFound()

  const [ownerName, seriesName, baseDocNos, quotationSeriesName, quotationOwnerName] = await Promise.all([
    salesOrder ? getOwnerName(dbCode, salesOrder.DocumentsOwner) : (currentOwner?.name ?? ''),
    salesOrder ? getOrderSeriesName(dbCode, salesOrder.Series) : null,
    salesOrder
      ? getBaseQuotationNos(
          dbCode,
          salesOrder.DocumentLines.flatMap((line) =>
            line.BaseType === Number(QUOTATION_OBJECT_CODE) && line.BaseEntry ? [line.BaseEntry] : []
          )
        )
      : {},
    baseQuotation ? getQuotationSeriesName(dbCode, baseQuotation.Series) : null,
    baseQuotation && isAdmin ? getOwnerName(dbCode, baseQuotation.DocumentsOwner) : ''
  ])

  //* a copy keeps the quotation's owner for an admin, everyone else owns what they create
  const owner = salesOrder
    ? { EmployeeID: salesOrder.DocumentsOwner, name: ownerName }
    : baseQuotation && isAdmin
      ? { EmployeeID: baseQuotation.DocumentsOwner, name: quotationOwnerName }
      : (currentOwner ?? { EmployeeID: null, name: '' })

  const baseQuotationNo = baseQuotation ? formatDocNo(quotationSeriesName, baseQuotation.DocNum) : null

  const pageMetaData = baseQuotation
    ? { title: 'Add Sales Order', description: `Copied from sales quotation ${baseQuotationNo}. Review it and save to create it in SAP.` }
    : isAdd
      ? { title: 'Add Sales Order', description: 'Fill in the form to create a new sales order in SAP.' }
      : { title: 'Edit Sales Order', description: 'Edit the form to update this sales order in SAP.' }

  return (
    <ContentContainer>
      <SalesOrderForm
        pageMetaData={pageMetaData}
        salesOrder={salesOrder}
        baseQuotation={baseQuotation}
        baseQuotationNo={baseQuotationNo}
        baseDocNos={baseQuotation && baseQuotationNo ? { [baseQuotation.DocEntry]: baseQuotationNo } : baseDocNos}
        seriesName={seriesName}
        owner={owner}
        isAdmin={isAdmin}
        database={{ dbCode, name: database?.name ?? dbCode ?? '' }}
      />
    </ContentContainer>
  )
}
