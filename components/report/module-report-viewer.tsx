'use client'

import dynamic from 'next/dynamic'

import { ReportListItem } from '@/actions/report'
import EmptyState from '@/components/empty-state'
import { Icons } from '@/components/icons'
import { Badge } from '@/components/ui/badge'
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '@/components/ui/combobox'
import { InputGroupAddon } from '@/components/ui/input-group'
import { REPORT_DB_CODE_PARAM, ReportModuleKey } from '@/constants/report'
import { useModuleReport } from '@/hooks/use-module-report'
import { cn } from '@/lib/utils'
import ReportError from './report-error'
import ReportFullscreen from './report-fullscreen'
import ReportInitializing from './report-initializing'

const ReportViewer = dynamic(() => import('./report-viewer'), { ssr: false, loading: () => <ReportInitializing /> })

export type ModuleReport = ReturnType<typeof useModuleReport>

type ReportPickerProps = {
  reports: ReportListItem[]
  report: ModuleReport
  className?: string
}

export function ReportPicker({ reports, report, className }: ReportPickerProps) {
  return (
    <Combobox
      items={reports}
      itemToStringLabel={(item: ReportListItem) => item.title}
      value={report.selectedReport}
      onValueChange={(item: ReportListItem | null) => {
        //* a report is always open, clearing the search keeps the current one
        if (item) report.handleSelect(item.code)
      }}
    >
      <ComboboxInput className={cn('w-full sm:w-80', className)} placeholder='Search reports'>
        <InputGroupAddon align='inline-start'>
          <Icons.report className='text-muted-foreground' />
        </InputGroupAddon>
      </ComboboxInput>

      <ComboboxContent>
        <ComboboxEmpty>No reports found.</ComboboxEmpty>
        <ComboboxList>
          {(item: ReportListItem) => (
            <ComboboxItem key={item.code} value={item}>
              {item.title}
              {item.isDefault && <Badge>Default</Badge>}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

type ModuleReportContentProps = {
  moduleKey: ReportModuleKey
  reports: ReportListItem[]
  report: ModuleReport
  params?: Record<string, unknown>
  dbCode: string | null
  emptyTitle?: string
}

export function ModuleReportContent({
  moduleKey,
  reports,
  report,
  params,
  dbCode,
  emptyTitle = 'No reports available for your role'
}: ModuleReportContentProps) {
  const { selectedReport, file, isLoading, error, setError } = report

  if (reports.length < 1 || !selectedReport) {
    return <EmptyState title={emptyTitle} description='Ask an admin to assign a report to your role.' />
  }

  const errorCard = error && (
    <ReportError
      title={selectedReport.title}
      message={error.message}
      action={reports.length > 1 ? <p className='text-muted-foreground text-sm'>Try another report from the list.</p> : undefined}
    />
  )

  //* load and params errors come before the viewer mounts
  if (error && error.kind !== 'data') return errorCard

  if (isLoading) return <ReportInitializing />

  if (!file) return <ReportError title={selectedReport.title} message="This report can't be opened. It may have been removed." />

  //* the company goes last so a caller can't override it
  const viewerParams = { ...params, [REPORT_DB_CODE_PARAM]: dbCode ?? '' }

  return (
    <ReportFullscreen>
      <ReportViewer
        key={`${file.code}-${dbCode}`}
        type={file.type}
        data={file.data}
        moduleKey={moduleKey}
        params={viewerParams}
        onError={setError}
      />

      {/* //! covers the viewer instead of unmounting it, stimulsoft still finishes rendering after a data error */}
      {error && <div className='bg-background absolute inset-0 z-20 flex flex-col'>{errorCard}</div>}
    </ReportFullscreen>
  )
}
