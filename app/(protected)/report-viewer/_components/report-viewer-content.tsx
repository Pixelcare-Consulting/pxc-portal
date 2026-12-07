'use client'

import { useRouter, useSearchParams } from 'next/navigation'

import { ReportListItem } from '@/actions/report'
import Header from '@/components/header'
import ContentWrapper from '@/components/content-wrapper'
import { ModuleReportContent, ReportPicker } from '@/components/report/module-report-viewer'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useModuleReport } from '@/hooks/use-module-report'
import { handleTabChange } from '@/lib/event-handler'

const TABS = [
  { value: '0', title: 'Dashboards', type: 'DASHBOARD', empty: 'No dashboards available for your role' },
  { value: '1', title: 'Paginated', type: 'PAGINATED', empty: 'No paginated reports available for your role' }
] as const

type ReportViewerContentProps = {
  reports: ReportListItem[]
  dbCode: string | null
}

//* dashboards and paginated reports in their own tabs, each with its own default, the picker sits in the header
export default function ReportViewerContent({ reports, dbCode }: ReportViewerContentProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const tabParam = searchParams.get('tab')
  const activeTab = TABS.find((tab) => tab.value === tabParam) ?? TABS[0]

  const dashboards = reports.filter((report) => report.type === 'DASHBOARD')
  const paginated = reports.filter((report) => report.type === 'PAGINATED')

  //* a tab loads its report only once it is opened
  const dashboardReport = useModuleReport(dashboards, activeTab.type === 'DASHBOARD')
  const paginatedReport = useModuleReport(paginated, activeTab.type === 'PAGINATED')

  const tabState = {
    DASHBOARD: { reports: dashboards, report: dashboardReport },
    PAGINATED: { reports: paginated, report: paginatedReport }
  }

  const active = tabState[activeTab.type]

  return (
    <Tabs
      value={activeTab.value}
      onValueChange={(value) => handleTabChange(router, searchParams, value)}
      className='flex h-full w-full flex-1 flex-col gap-5'
    >
      <Header title='Report Viewer' description='Dashboards and reports you can open'>
        <div className='ml-auto flex flex-wrap items-center gap-2'>
          <TabsList>
            {TABS.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.title}
              </TabsTrigger>
            ))}
          </TabsList>

          {active.reports.length > 0 && <ReportPicker reports={active.reports} report={active.report} />}
        </div>
      </Header>

      {TABS.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className='flex min-h-0 flex-1 flex-col'>
          <ContentWrapper className='h-full p-2'>
            <div className='flex min-h-0 flex-1 flex-col'>
              <ModuleReportContent
                moduleKey='STANDALONE'
                reports={tabState[tab.type].reports}
                report={tabState[tab.type].report}
                dbCode={dbCode}
                emptyTitle={tab.empty}
              />
            </div>
          </ContentWrapper>
        </TabsContent>
      ))}
    </Tabs>
  )
}
