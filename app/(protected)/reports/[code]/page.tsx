import { notFound } from 'next/navigation'

import { getReportByCode } from '@/actions/report'
import { getCurrentUserWithAbility } from '@/actions/user'
import { ReportType } from '@/prisma/generated/enums'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { REPORT_TYPE_LABELS } from '@/constants/report'
import { authorizePage } from '@/lib/authorization'
import { getCurrentDbCode } from '@/lib/sap/access'
import ContentContainer from '../../_components/content-container'
import ReportForm from '../_components/report-form'

type ReportPageProps = { params: Promise<{ code: string }>; searchParams: Promise<{ type?: string }> }

export default async function ReportPage({ params, searchParams }: ReportPageProps) {
  const [{ code }, { type: typeParam }] = await Promise.all([params, searchParams])

  const isAdd = code === 'add'

  const [report, currentUserWithAbility, dbCode] = await Promise.all([
    isAdd ? null : getReportByCode(parseInt(code)),
    getCurrentUserWithAbility(),
    getCurrentDbCode()
  ])

  if (!isAdd && !report) notFound()

  //* check authorization for create, edit
  const requiredAction = isAdd ? PERMISSIONS_ALLOWED_ACTIONS.CREATE : PERMISSIONS_ALLOWED_ACTIONS.EDIT
  authorizePage(currentUserWithAbility?.ability, requiredAction, PERMISSIONS_CODES.REPORTS)

  //* a new report takes its type from the add menu, a saved one keeps its own
  const type = report?.type ?? (Object.values(ReportType) as string[]).find((value) => value === typeParam?.toUpperCase())

  if (!type) notFound()

  const typeLabel = REPORT_TYPE_LABELS[type as ReportType]

  const pageMetaData = isAdd
    ? { title: `Add ${typeLabel} Report`, description: 'Design the report, then save it with its details.' }
    : { title: `Edit ${typeLabel} Report`, description: 'Update the design or the details of this report.' }

  return (
    <ContentContainer>
      <ReportForm pageMetaData={pageMetaData} report={report} type={type as ReportType} dbCode={dbCode} />
    </ContentContainer>
  )
}
