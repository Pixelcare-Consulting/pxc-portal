'use client'

import { getReportByCode } from '@/actions/report'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import ContentWrapper from '@/components/content-wrapper'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import ReadOnlyField from '@/components/read-only-field'
import RecordMetaData from '@/components/record-meta-data'
import Copy from '@/components/copy'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { REPORT_MODULES, REPORT_TYPE_LABELS, ReportModuleKey } from '@/constants/report'

type ReportOverviewTabProps = { report: NonNullable<Awaited<ReturnType<typeof getReportByCode>>> }

export default function ReportOverviewTab({ report }: ReportOverviewTabProps) {
  const moduleConfig = REPORT_MODULES[report.moduleKey as ReportModuleKey]
  const params: readonly string[] = moduleConfig?.params ?? []

  return (
    <ContentWrapper className='h-full'>
      <ScrollArea className='min-h-0 flex-1 p-4' type='auto'>
        <Row className='w-full' gap={5}>
          <Column>
            <ReadOnlyFieldHeader title='Overview' description="Report's overview information" />
            <Separator className='mt-4' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='ID' value={report.code}>
              <Copy value={report.code} />
            </ReadOnlyField>
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Title' value={report.title} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='File Name' value={report.fileName} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Type' value={REPORT_TYPE_LABELS[report.type]} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Module' value={moduleConfig?.label ?? report.moduleKey} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField
              title='Variables Filled In'
              value={['DbCode', ...params].join(', ')}
              description='The portal sets these when it opens the report'
            />
          </Column>

          <Column>
            <ReadOnlyField title='Description' value={report.description} />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Setting' description='Report configured settings' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Active' value={report.isActive ? 'Yes' : 'No'} description='Is this report active?' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Default' value={report.isDefault ? 'Yes' : 'No'} description='Opens first on its module page' />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Record Meta Data' description="Report's record meta data" />
          </Column>

          <RecordMetaData
            createdAt={report.createdAt}
            updatedAt={report.updatedAt}
            deletedAt={report.deletedAt}
            createdBy={report.createdBy}
            updatedBy={report.updatedBy}
            deletedBy={report.deletedBy}
          />
        </Row>
      </ScrollArea>
    </ContentWrapper>
  )
}
