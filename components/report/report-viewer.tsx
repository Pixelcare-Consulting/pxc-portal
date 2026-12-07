'use client'

import { Viewer as DashboardViewer } from 'stimulsoft-dashboards-js-react/viewer'
import { Viewer as PaginatedViewer } from 'stimulsoft-reports-js-react/viewer'

import { useReportViewer } from '@/hooks/use-report-viewer'
import { ReportType } from '@/prisma/generated/enums'
import { ReportModuleKey } from '@/constants/report'
import { ReportViewerError } from '@/lib/stimulsoft'
import ReportInitializing from './report-initializing'

type ReportViewerProps = {
  type: ReportType
  data?: string | null
  params?: Record<string, unknown>
  moduleKey?: ReportModuleKey
  onError?: (error: ReportViewerError) => void
}

//! import with next/dynamic and ssr false, stimulsoft needs the browser
export default function ReportViewer({ type, data, params, moduleKey, onError }: ReportViewerProps) {
  const { report, options, handleEndProcessData } = useReportViewer({ type, data, params, moduleKey, onError })

  if (!report || !options) return <ReportInitializing />

  const Viewer = type === 'DASHBOARD' ? DashboardViewer : PaginatedViewer

  return (
    //! stimulsoft wraps the viewer in a plain div, without a height its 100% falls back to 300px
    <div className='h-full min-h-0 flex-1 [&>div]:h-full'>
      <Viewer report={report} options={options} onEndProcessData={handleEndProcessData} />
    </div>
  )
}
