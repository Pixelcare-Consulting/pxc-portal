'use client'

import { SalesOrderLookups } from '@/actions/sales-order'
import { SapOrder } from '@/types/sap'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import ContentWrapper from '@/components/content-wrapper'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import ReadOnlyField from '@/components/read-only-field'
import Copy from '@/components/copy'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { DOC_TYPE_OPTIONS, formatDocNo, toCurrencyTypeLabel, toDocumentStatus } from '@/constants/sales-document'
import { toOptionLabel } from '@/constants/business-partner'
import { formatDate } from '@/lib/utils'
import { formatSapDateTime } from '@/lib/sap/utils'
import DocumentStatusBadge from '@/components/sales-document/document-status-badge'

type SalesOrderOverviewTabProps = {
  order: SapOrder
  lookups: SalesOrderLookups | null
  ownerName: string
  seriesName: string | null
  contactName: string | null
  baseDocNos: Record<number, string>
}

export default function SalesOrderOverviewTab({
  order,
  lookups,
  ownerName,
  seriesName,
  contactName,
  baseDocNos
}: SalesOrderOverviewTabProps) {
  const salesEmployee = lookups?.salesPersons.find((s) => s.SalesEmployeeCode === order.SalesPersonCode)?.SalesEmployeeName ?? ''
  const companyCurrencies = { localCurrency: lookups?.localCurrency ?? null, systemCurrency: lookups?.systemCurrency ?? null }
  const copiedFrom = Object.values(baseDocNos)
    .map((no) => `Sales Quotation ${no}`)
    .join(', ')

  const date = (value?: string | null) => formatDate(value, 'MMM d, yyyy')
  //! sap saves line breaks as a bare \r, which css doesn't break on
  const multiline = (value?: string | null) => (
    <span className='w-full py-2 wrap-break-word whitespace-pre-wrap'>{value?.replace(/\r\n?/g, '\n') ?? ''}</span>
  )

  return (
    <ContentWrapper className='h-full'>
      <ScrollArea className='min-h-0 flex-1 p-4' type='auto'>
        <Row className='w-full' gap={5}>
          {/* //* general */}
          <Column>
            <ReadOnlyFieldHeader title='General' description='Business partner and reference details of the order' />
            <Separator className='mt-4' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Business Partner' value={order.CardCode}>
              <Copy value={order.CardCode} />
            </ReadOnlyField>
          </Column>

          <Column md={6} lg={6}>
            <ReadOnlyField title='Name' value={order.CardName} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Contact Person' value={contactName ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Customer Ref. No.' value={order.NumAtCard ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Currency' value={toCurrencyTypeLabel(order.DocCurrency, companyCurrencies)} />
          </Column>

          {/* //* document */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Document' description='Numbering, status and dates' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='No.' value={formatDocNo(seriesName, order.DocNum)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Status' value={<DocumentStatusBadge status={toDocumentStatus(order)} />} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Item/Service Type' value={toOptionLabel(DOC_TYPE_OPTIONS, order.DocType)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Copied From' value={copiedFrom} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Posting Date' value={date(order.DocDate)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Delivery Date' value={date(order.DocDueDate)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Document Date' value={date(order.TaxDate)} />
          </Column>

          {/* //* sales */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Sales' description='Who handles this order' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Sales Employee' value={salesEmployee} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Owner' value={ownerName} />
          </Column>

          <Column md={12} lg={6}>
            <ReadOnlyField title='Remarks' value={multiline(order.Comments)} />
          </Column>

          {/* //* logistics */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Logistics' description='Billing and shipping addresses of the business partner' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Bill To' value={order.PayToCode ?? ''} />
          </Column>

          <Column md={12} lg={9}>
            <ReadOnlyField title='Address' value={multiline(order.Address)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Ship To' value={order.ShipToCode ?? ''} />
          </Column>

          <Column md={12} lg={9}>
            <ReadOnlyField title='Ship-to Address' value={multiline(order.Address2)} />
          </Column>

          {/* //* terms and conditions */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Terms and Conditions' description='Terms printed on the order' />
          </Column>

          <Column>
            <ReadOnlyField title='Payment' value={multiline(order.U_TC_Payment)} />
          </Column>

          <Column>
            <ReadOnlyField title='Delivery' value={multiline(order.U_TC_Delivery)} />
          </Column>

          <Column>
            <ReadOnlyField title='Validity' value={multiline(order.U_TC_Validity)} />
          </Column>

          <Column>
            <ReadOnlyField title='Implementation' value={multiline(order.U_TC_ImplemService)} />
          </Column>

          <Column>
            <ReadOnlyField title='Remarks' value={multiline(order.U_TC_Remarks)} />
          </Column>

          <Column>
            <ReadOnlyField title='Assumptions' value={multiline(order.U_TC_Assumptions)} />
          </Column>

          {/* //* record meta data */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Record Meta Data' description="Sales order's record meta data" />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField
              title='Created At'
              value={formatSapDateTime(order.CreationDate, order.DocTime, 'MM-dd-yyyy hh:mm a', 'MM-dd-yyyy')}
            />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField
              title='Updated At'
              value={formatSapDateTime(order.UpdateDate, order.UpdateTime, 'MM-dd-yyyy hh:mm a', 'MM-dd-yyyy')}
            />
          </Column>
        </Row>
      </ScrollArea>
    </ContentWrapper>
  )
}
