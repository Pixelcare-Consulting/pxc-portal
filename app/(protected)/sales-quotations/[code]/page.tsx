import { notFound, redirect } from 'next/navigation'

import { getCurrentUserWithAbility } from '@/actions/user'
import { getCurrentOwner, getOwnerName, getQuotationSeriesName, getSalesQuotationByDocEntry } from '@/actions/sales-quotation'
import { getCurrentDbCode } from '@/lib/sap/access'
import { authorizePage } from '@/lib/authorization'
import { isSapUnreachable } from '@/lib/sap/utils'
import SapUnreachable from '@/components/sap-unreachable'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { isQuotationEditable } from '@/constants/sales-quotation'
import { SUPER_USER_ROLE_KEY } from '@/constants/role'
import db from '@/lib/db'
import ContentContainer from '../../_components/content-container'
import SalesQuotationForm from '../_components/sales-quotation-form'

export default async function SalesQuotationPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const isAdd = code === 'add'
  const docEntry = Number(code)

  if (!isAdd && (!Number.isInteger(docEntry) || docEntry < 1)) notFound()

  const [dbCode, currentUserWithAbility] = await Promise.all([getCurrentDbCode(), getCurrentUserWithAbility()])

  //* check authorization for create, edit
  const requiredAction = isAdd ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
  authorizePage(currentUserWithAbility?.ability, requiredAction, PERMISSIONS_CODES.SALES_QUOTATIONS)

  const [result, currentOwner, database] = await Promise.all([
    isAdd ? null : getSalesQuotationByDocEntry(dbCode, docEntry),
    isAdd ? getCurrentOwner(dbCode, currentUserWithAbility?.userCode) : null,
    dbCode ? db.sapDatabase.findUnique({ where: { dbCode }, select: { name: true } }) : null
  ])

  //* an admin picks the owner, everyone else is set from their employee profile
  const isAdmin = currentUserWithAbility?.roleKey === SUPER_USER_ROLE_KEY

  if (!isAdd && (!result || (!result.ok && result.status === 404))) notFound()

  //* sap not answering gets a retry screen instead of the error page
  if (result && !result.ok && isSapUnreachable(result)) {
    return (
      <ContentContainer>
        <SapUnreachable backUrl='/sales-quotations' />
      </ContentContainer>
    )
  }

  //* any other sap failure goes to the error page instead of an empty form
  if (result && !result.ok) throw new Error(result.message)

  const salesQuotation = result?.ok ? result.data : null

  //* closed and cancelled ones are read only
  if (salesQuotation && !isQuotationEditable(salesQuotation)) redirect(`/sales-quotations/${salesQuotation.DocEntry}/view`)

  const [ownerName, seriesName] = salesQuotation
    ? await Promise.all([getOwnerName(dbCode, salesQuotation.DocumentsOwner), getQuotationSeriesName(dbCode, salesQuotation.Series)])
    : [currentOwner?.name ?? '', null]

  const owner = salesQuotation
    ? { EmployeeID: salesQuotation.DocumentsOwner, name: ownerName }
    : (currentOwner ?? { EmployeeID: null, name: '' })

  const pageMetaData = isAdd
    ? { title: 'Add Sales Quotation', description: 'Fill in the form to create a new sales quotation in SAP.' }
    : { title: 'Edit Sales Quotation', description: 'Edit the form to update this sales quotation in SAP.' }

  return (
    <ContentContainer>
      <SalesQuotationForm
        pageMetaData={pageMetaData}
        salesQuotation={salesQuotation}
        seriesName={seriesName}
        owner={owner}
        isAdmin={isAdmin}
        database={{ dbCode, name: database?.name ?? dbCode ?? '' }}
      />
    </ContentContainer>
  )
}
