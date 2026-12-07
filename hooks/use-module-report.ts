'use client'

import { useEffect, useState } from 'react'
import { useAction } from 'next-safe-action/hooks'

import { getViewableReportDataClient, ReportListItem } from '@/actions/report'
import { pickDefaultReport } from '@/lib/report'
import { ReportViewerError } from '@/lib/stimulsoft'

//* picks a report from the list and loads its file, the page renders the picker and the viewer
export function useModuleReport(reports: ReportListItem[], isEnabled = true) {
  const [selectedCode, setSelectedCode] = useState<number | null>(() => pickDefaultReport(reports)?.code ?? null)
  const [error, setError] = useState<ReportViewerError | null>(null)

  const reportData = useAction(getViewableReportDataClient)

  const selectedReport = reports.find((report) => report.code === selectedCode) ?? null
  const file = reportData.result.data
  const isLoading = reportData.isExecuting || reportData.isIdle || file?.code !== selectedCode

  //* fetch one report file at a time, they can be large
  useEffect(() => {
    if (!isEnabled || !selectedCode || file?.code === selectedCode) return

    setError(null)
    reportData.execute({ code: selectedCode })
  }, [selectedCode, isEnabled])

  const handleSelect = (code: number) => {
    setError(null)
    setSelectedCode(code)
  }

  return { selectedCode, selectedReport, file, isLoading, error, setError, handleSelect }
}
