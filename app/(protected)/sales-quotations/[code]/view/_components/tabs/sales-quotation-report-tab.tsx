'use client'

import { ReportListItem } from '@/actions/report'
import { SapQuotation } from '@/types/sap'
import ContentWrapper from '@/components/content-wrapper'
import { ModuleReport, ModuleReportContent } from '@/components/report/module-report-viewer'

type SalesQuotationReportTabProps = { quotation: SapQuotation; reports: ReportListItem[]; report: ModuleReport; dbCode: string | null }

//* the picker sits in the page header, this tab shows only the report
export default function SalesQuotationReportTab({ quotation, reports, report, dbCode }: SalesQuotationReportTabProps) {
  return (
    <ContentWrapper className='h-full p-2'>
      <div className='flex min-h-0 flex-1 flex-col'>
        <ModuleReportContent
          moduleKey='SALES_QUOTATION'
          reports={reports}
          report={report}
          params={{ p_doc_entry: quotation.DocEntry }}
          dbCode={dbCode}
        />
      </div>
    </ContentWrapper>
  )
}
