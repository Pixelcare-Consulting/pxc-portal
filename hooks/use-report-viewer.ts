'use client'

import { useEffect, useRef, useState } from 'react'

import { logger } from '@/lib/logger'
import { ReportType } from '@/prisma/generated/enums'
import { ReportModuleKey } from '@/constants/report'
import { applyReportParams, findMissingReportParams, ReportViewerError, setupStimulsoft } from '@/lib/stimulsoft'

type UseReportViewerProps = {
  type: ReportType
  data?: string | null
  params?: Record<string, unknown>
  moduleKey?: ReportModuleKey
  onError?: (error: ReportViewerError) => void
}

export function useReportViewer({ type, data, params, moduleKey, onError }: UseReportViewerProps) {
  const [report, setReport] = useState<any>()
  const [options, setOptions] = useState<any>()

  //* a ref so a new callback each render does not reload the report
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  const paramsKey = JSON.stringify(params ?? {})

  useEffect(() => {
    let isCancelled = false
    let loadedReport: any = null

    const fail = (error: ReportViewerError) => {
      if (!isCancelled) onErrorRef.current?.(error)
    }

    async function load() {
      //* load module
      const stimulsoft =
        type === 'DASHBOARD'
          ? (await import('stimulsoft-dashboards-js-react/viewer')).Stimulsoft
          : (await import('stimulsoft-reports-js-react/viewer')).Stimulsoft

      //* license activation and web server URL
      await setupStimulsoft(stimulsoft)

      if (isCancelled) return

      //* create report
      const nextReport = new stimulsoft.Report.StiReport()

      //* load report
      try {
        if (data) nextReport.load(data)
      } catch (err: any) {
        logger.error(err, '[REPORT_VIEWER_LOAD_ERROR]:')
        return fail({ kind: 'load', message: "This report file can't be opened." })
      }

      //! a report without its module variables would show every record
      if (moduleKey) {
        const missing = findMissingReportParams(nextReport, moduleKey)
        if (missing.length > 0) return fail({ kind: 'params', message: `This report is missing the ${missing.join(', ')} variable.` })
      }

      //* inject parameters
      applyReportParams(nextReport, JSON.parse(paramsKey))

      //* configure options
      const nextOptions = new stimulsoft.Viewer.StiViewerOptions()

      nextOptions.height = '100%'
      nextOptions.toolbar.showAboutButton = false
      nextOptions.toolbar.showFullScreenButton = false
      nextOptions.toolbar.showOpenButton = false
      nextOptions.appearance.parametersPanelColumnsCount = 3
      //! the viewer scrolls itself, our layout clips the page so the page can't scroll
      nextOptions.appearance.scrollbarsMode = true

      //! the page left or the inputs changed while loading, drop this report
      if (isCancelled) return nextReport.dispose?.()

      //* set report and options
      loadedReport = nextReport
      setReport(nextReport)
      setOptions(nextOptions)
    }

    load().catch((err) => {
      logger.error(err, '[REPORT_VIEWER_ERROR]:')
      fail({ kind: 'load', message: "This report file can't be opened." })
    })

    return () => {
      isCancelled = true

      try {
        loadedReport?.dispose?.()
      } catch (err: any) {
        logger.error(err, '[REPORT_VIEWER_DISPOSE_ERROR]:')
      }

      setReport(undefined)
      setOptions(undefined)
    }
  }, [type, data, paramsKey, moduleKey])

  //* the proxy answers a failed query with success false and a notice
  const handleEndProcessData = (args: any) => {
    const result = args?.result

    if (result && result.success === false) {
      onErrorRef.current?.({ kind: 'data', message: result.notice || 'The report data could not be loaded.' })
    }
  }

  return { report, options, handleEndProcessData }
}
