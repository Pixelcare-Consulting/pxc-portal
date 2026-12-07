'use client'

import { SalesQuotationLookups } from '@/actions/sales-quotation'
import { SapQuotation } from '@/types/sap'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import ContentWrapper from '@/components/content-wrapper'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import ReadOnlyField from '@/components/read-only-field'
import Copy from '@/components/copy'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { DOC_TYPE_OPTIONS, formatQuotationNo, toCurrencyTypeLabel, toQuotationStatus } from '@/constants/sales-quotation'
import { toOptionLabel } from '@/constants/business-partner'
import { formatDate } from '@/lib/utils'
import { formatSapDateTime } from '@/lib/sap/utils'
import QuotationStatusBadge from '../../../../_components/quotation-status-badge'

type SalesQuotationOverviewTabProps = {
  quotation: SapQuotation
  lookups: SalesQuotationLookups | null
  ownerName: string
  seriesName: string | null
  contactName: string | null
}

export default function SalesQuotationOverviewTab({
  quotation,
  lookups,
  ownerName,
  seriesName,
  contactName
}: SalesQuotationOverviewTabProps) {
  const salesEmployee = lookups?.salesPersons.find((s) => s.SalesEmployeeCode === quotation.SalesPersonCode)?.SalesEmployeeName ?? ''
  const companyCurrencies = { localCurrency: lookups?.localCurrency ?? null, systemCurrency: lookups?.systemCurrency ?? null }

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
            <ReadOnlyFieldHeader title='General' description='Business partner and reference details of the quotation' />
            <Separator className='mt-4' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Business Partner' value={quotation.CardCode}>
              <Copy value={quotation.CardCode} />
            </ReadOnlyField>
          </Column>

          <Column md={6} lg={6}>
            <ReadOnlyField title='Name' value={quotation.CardName} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Contact Person' value={contactName ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Customer Ref. No.' value={quotation.NumAtCard ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Currency' value={toCurrencyTypeLabel(quotation.DocCurrency, companyCurrencies)} />
          </Column>

          {/* //* document */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Document' description='Numbering, status and dates' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='No.' value={formatQuotationNo(seriesName, quotation.DocNum)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Status' value={<QuotationStatusBadge status={toQuotationStatus(quotation)} />} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Item/Service Type' value={toOptionLabel(DOC_TYPE_OPTIONS, quotation.DocType)} />
          </Column>

          <Column md={6} lg={3}>
            {null}
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Posting Date' value={date(quotation.DocDate)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Valid Until' value={date(quotation.DocDueDate)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Document Date' value={date(quotation.TaxDate)} />
          </Column>

          {/* //* sales */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Sales' description='Who handles this quotation' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Sales Employee' value={salesEmployee} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Owner' value={ownerName} />
          </Column>

          <Column md={12} lg={6}>
            <ReadOnlyField title='Remarks' value={multiline(quotation.Comments)} />
          </Column>

          {/* //* logistics */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Logistics' description='Billing address of the business partner' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Bill To' value={quotation.PayToCode ?? ''} />
          </Column>

          <Column md={12} lg={9}>
            <ReadOnlyField title='Address' value={multiline(quotation.Address)} />
          </Column>

          {/* //* terms and conditions */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Terms and Conditions' description='Terms printed on the quotation' />
          </Column>

          <Column>
            <ReadOnlyField title='Payment' value={multiline(quotation.U_TC_Payment)} />
          </Column>

          <Column>
            <ReadOnlyField title='Delivery' value={multiline(quotation.U_TC_Delivery)} />
          </Column>

          <Column>
            <ReadOnlyField title='Validity' value={multiline(quotation.U_TC_Validity)} />
          </Column>

          <Column>
            <ReadOnlyField title='Implementation' value={multiline(quotation.U_TC_ImplemService)} />
          </Column>

          <Column>
            <ReadOnlyField title='Remarks' value={multiline(quotation.U_TC_Remarks)} />
          </Column>

          <Column>
            <ReadOnlyField title='Assumptions' value={multiline(quotation.U_TC_Assumptions)} />
          </Column>

          {/* //* record meta data */}
          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Record Meta Data' description="Sales quotation's record meta data" />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField
              title='Created At'
              value={formatSapDateTime(quotation.CreationDate, quotation.DocTime, 'MM-dd-yyyy hh:mm a', 'MM-dd-yyyy')}
            />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField
              title='Updated At'
              value={formatSapDateTime(quotation.UpdateDate, quotation.UpdateTime, 'MM-dd-yyyy hh:mm a', 'MM-dd-yyyy')}
            />
          </Column>
        </Row>
      </ScrollArea>
    </ContentWrapper>
  )
}
