'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'

import { getReportByCode } from '@/actions/report'
import ContentWrapper from '@/components/content-wrapper'
import ReportError from '@/components/report/report-error'
import ReportFullscreen from '@/components/report/report-fullscreen'
import ReportInitializing from '@/components/report/report-initializing'
import { REPORT_DB_CODE_PARAM, ReportModuleKey } from '@/constants/report'
import { ReportViewerError } from '@/lib/stimulsoft'

const ReportViewer = dynamic(() => import('@/components/report/report-viewer'), { ssr: false, loading: () => <ReportInitializing /> })

type ReportViewerTabProps = { report: NonNullable<Awaited<ReturnType<typeof getReportByCode>>>; dbCode: string | null }

//* a preview, the module's other variables come from stimulsoft's own parameters panel
export default function ReportViewerTab({ report, dbCode }: ReportViewerTabProps) {
  const [error, setError] = useState<ReportViewerError | null>(null)

  return (
    <ContentWrapper className='h-full p-2'>
      {error ? (
        <ReportError title={report.title} message={error.message} />
      ) : (
        <ReportFullscreen>
          <ReportViewer
            key={`${report.code}-${dbCode}`}
            type={report.type}
            data={report.data}
            moduleKey={report.moduleKey as ReportModuleKey}
            params={{ [REPORT_DB_CODE_PARAM]: dbCode ?? '' }}
            onError={setError}
          />
        </ReportFullscreen>
      )}
    </ContentWrapper>
  )
}
