'use client'

import { Designer as DashboardDesigner } from 'stimulsoft-dashboards-js-react/designer'
import { Designer as PaginatedDesigner } from 'stimulsoft-reports-js-react/designer'

import { useReportDesigner } from '@/hooks/use-report-designer'
import { ReportType } from '@/prisma/generated/enums'
import ReportInitializing from './report-initializing'
import ReportError from './report-error'

type ReportDesignerProps = {
  type: ReportType
  data?: string | null
  params?: Record<string, unknown>
  onSave: (data: string) => void
}

//! the designer's dispose leaves its preview viewer's resize listener, a later resize reads the disposed designer
//! kept outside the component so the ref stays the same and its cleanup runs only on unmount
function disposePreviewViewer(container: HTMLDivElement | null) {
  if (!container) return

  //* runs before the stimulsoft wrapper unmounts, so the viewer is still in the DOM
  return () => {
    const viewer = (container.querySelector('[id$="_Viewer"]') as any)?.jsObject

    clearTimeout(viewer?.service?.resizeTimer)
    viewer?.viewer?.dispose?.()
  }
}

//* adding a SAP data source loads every SAP table into the page, which makes the designer laggy
//* because it adds a lot of elements to the DOM that are not needed, but once you save the report then open and edit
//* it again it is smooth, because the table list loaded while creating is not loaded again
//! import with next/dynamic and ssr false, stimulsoft needs the browser
export default function ReportDesigner({ type, data, params, onSave }: ReportDesignerProps) {
  const { report, options, loadError } = useReportDesigner({ type, data, params })

  if (loadError) return <ReportError title='Report designer' message={loadError} />
  if (!report || !options) return <ReportInitializing />

  const Designer = type === 'DASHBOARD' ? DashboardDesigner : PaginatedDesigner

  const handleSaveReport = (args: any) => {
    //! stops stimulsoft downloading the .mrt, the details modal saves it instead
    args.preventDefault = true

    onSave(args.report.saveToJsonString())
  }

  return (
    //! isolate keeps the designer's z-index 10000 from covering modals and toasts
    <div ref={disposePreviewViewer} className='relative isolate h-full min-h-0 flex-1'>
      <Designer report={report} options={options} onSaveReport={handleSaveReport} />
    </div>
  )
}
