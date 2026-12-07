import { logger } from '@/lib/logger'
import { REPORT_DATABASES, REPORT_DATA_ROUTE, REPORT_MODULES, ReportModuleKey } from '@/constants/report'
import { getStimulsoftLicenseKeyClient } from '@/actions/stimulsoft'

export type ReportViewerError = { kind: 'load' | 'params' | 'data'; message: string }

const ALLOWED_DATABASES: string[] = Object.values(REPORT_DATABASES)

//* fills report variables from a params map, a name the report never declared is skipped
export function applyReportParams(report: any, params?: Record<string, unknown>) {
  if (!params) return

  Object.entries(params).forEach(([key, value]) => {
    const variable = report?.dictionary?.variables?.getByName(key)

    if (!variable) return

    variable.value = value
  })
}

//* module variables the report never declared
export function findMissingReportParams(report: any, moduleKey: ReportModuleKey): string[] {
  const params: readonly string[] = REPORT_MODULES[moduleKey].params
  return params.filter((name) => !report?.dictionary?.variables?.getByName(name))
}

//* the designer lists only the databases the adapter and proxy support
export function limitDataSources(stimulsoft: any) {
  const databases: any[] = stimulsoft?.StiOptions?.Services?.databases ?? []

  databases.forEach((database) => {
    database.serviceEnabled = ALLOWED_DATABASES.includes(database.serviceName)
  })
}

//* license, data route, shared by the viewer and the designer
export async function setupStimulsoft(stimulsoft: any) {
  //* license key from the server
  try {
    const response = await getStimulsoftLicenseKeyClient()
    if (response?.data) stimulsoft.Base.StiLicense.key = response.data
  } catch (err: any) {
    logger.error(err, '[STIMULSOFT_LICENSE_ERROR]:')
  }

  //! connection tests, schema loads and queries go to the proxy, never to the adapter
  stimulsoft.StiOptions.WebServer.url = REPORT_DATA_ROUTE

  //! seconds, the default 30 cuts off a SAP schema load, the adapter itself allows 9 minutes per query
  stimulsoft.StiOptions.WebServer.timeout = 300

  //! stimulsoft prints adapter notices with console.error, next counts each as an issue, the error card shows them instead
  stimulsoft.System.StiError.consoleErrorLog = false
}
