'use client'

import { useEffect, useState } from 'react'

import { logger } from '@/lib/logger'
import { ReportType } from '@/prisma/generated/enums'
import { applyReportParams, limitDataSources, setupStimulsoft } from '@/lib/stimulsoft'

type UseReportDesignerProps = {
  type: ReportType
  data?: string | null
  params?: Record<string, unknown>
}

export function useReportDesigner({ type, data, params }: UseReportDesignerProps) {
  const [report, setReport] = useState<any>()
  const [options, setOptions] = useState<any>()
  const [loadError, setLoadError] = useState<string | null>(null)

  const paramsKey = JSON.stringify(params ?? {})

  useEffect(() => {
    let isCancelled = false
    let loadedReport: any = null

    async function load() {
      //* load module
      const stimulsoft =
        type === 'DASHBOARD'
          ? (await import('stimulsoft-dashboards-js-react/designer')).Stimulsoft
          : (await import('stimulsoft-reports-js-react/designer')).Stimulsoft

      //* license activation and web server URL
      await setupStimulsoft(stimulsoft)

      //* only PostgreSQL and MS SQL data sources
      limitDataSources(stimulsoft)

      if (isCancelled) return

      //* create report, a new dashboard needs its dashboard page
      const nextReport =
        !data && type === 'DASHBOARD' ? stimulsoft.Report.StiReport.createNewDashboard() : new stimulsoft.Report.StiReport()

      //* load report
      try {
        if (data) nextReport.load(data)
      } catch (err: any) {
        logger.error(err, '[REPORT_DESIGNER_LOAD_ERROR]:')
        setLoadError("This report file can't be opened.")
        return
      }

      //* inject parameters
      applyReportParams(nextReport, JSON.parse(paramsKey))

      //* configure options
      const nextOptions = new stimulsoft.Designer.StiDesignerOptions()

      nextOptions.height = '100%'
      nextOptions.toolbar.showFileMenuInfo = false
      nextOptions.toolbar.showFileMenuNew = false
      nextOptions.toolbar.showFileMenuOpen = false
      nextOptions.toolbar.showFileMenuClose = false
      nextOptions.toolbar.showFileMenuOptions = false
      nextOptions.toolbar.showFileMenuSaveAs = false
      nextOptions.toolbar.showAboutButton = false

      //* a report stays its own type, a dashboard adds only dashboards and a paginated report only pages
      nextOptions.toolbar.showNewPageButton = type === 'PAGINATED'
      nextOptions.toolbar.showNewDashboardButton = type === 'DASHBOARD'

      //! fills its positioned parent and drops stimulsoft's own resize button, ReportFullscreen does that job
      nextOptions.appearance.fullScreenMode = true
      nextOptions.appearance.showSaveDialog = false
      nextOptions.dictionary.showAdaptersInNewConnectionForm = false

      //! the page left or the inputs changed while loading, drop this report
      if (isCancelled) return nextReport.dispose?.()

      //* set report and options
      loadedReport = nextReport
      setReport(nextReport)
      setOptions(nextOptions)
    }

    load().catch((err) => {
      logger.error(err, '[REPORT_DESIGNER_ERROR]:')
      if (!isCancelled) setLoadError('The report designer could not start.')
    })

    return () => {
      isCancelled = true

      try {
        loadedReport?.dispose?.()
      } catch (err: any) {
        logger.error(err, '[REPORT_DESIGNER_DISPOSE_ERROR]:')
      }

      setReport(undefined)
      setOptions(undefined)
      setLoadError(null)
    }
  }, [type, data, paramsKey])

  return { report, options, loadError }
}
