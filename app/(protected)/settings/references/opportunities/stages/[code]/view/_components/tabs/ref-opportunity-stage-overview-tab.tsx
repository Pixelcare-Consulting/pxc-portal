'use client'

import { Row } from '@/components/row'
import { Column } from '@/components/column'
import ContentWrapper from '@/components/content-wrapper'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import { Separator } from '@/components/ui/separator'
import ReadOnlyField from '@/components/read-only-field'
import Copy from '@/components/copy'
import RecordMetaData from '@/components/record-meta-data'
import { ScrollArea } from '@/components/ui/scroll-area'
import { getRefOpportunityStageByCode } from '@/actions/reference-opportunity-stage'
import { Badge } from '@/components/ui/badge'
import { formatBadgeColorLabel, toBadgeVariant } from '@/lib/color'
import { OPPORTUNITY_STATUS_OPTIONS } from '@/lib/opportunity'

type RefOpportunityStageOverviewTabProps = {
  refOpportunityStage: NonNullable<Awaited<ReturnType<typeof getRefOpportunityStageByCode>>>
}

export default function RefOpportunityStageOverviewTab({ refOpportunityStage: stage }: RefOpportunityStageOverviewTabProps) {
  const statusLabel = OPPORTUNITY_STATUS_OPTIONS.find((option) => option.value === stage.status)?.label ?? stage.status

  return (
    <ContentWrapper className='h-full'>
      <ScrollArea className='min-h-0 flex-1 p-4' type='auto'>
        <Row className='w-full' gap={5}>
          <Column>
            <ReadOnlyFieldHeader title='Stages' description='Details of the stage' />
            <Separator className='mt-4' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Code' value={stage.code} description='Code must be unique for this reference type'>
              <Copy value={stage.code} />
            </ReadOnlyField>
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Name' value={stage.name} />
          </Column>

          <Column md={6}>
            <ReadOnlyField title='Description' value={stage.description} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Probability' value={`${stage.probability}%`} description='Chance of winning at this stage' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Status' value={statusLabel} description='Status an opportunity gets in this stage' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Order' value={stage.sortOrder} description='Change it with Reorder on the list' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField
              title='Color'
              description='Color of badge when displayed'
              value={stage.color ? <Badge variant={toBadgeVariant(stage.color)}>{formatBadgeColorLabel(stage.color)}</Badge> : ''}
            />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Settings' description="Configure the stage's settings" />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Active' value={stage.isActive ? 'Yes' : 'No'} description='Is this stage active?' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Default' value={stage.isDefault ? 'Yes' : 'No'} description='Is this stage default? Only 1 default' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='System' value={stage.isSystem ? 'Yes' : 'No'} description='System predefined reference' />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Record Meta Data' description='Stage record meta data' />
          </Column>

          <RecordMetaData
            createdAt={stage.createdAt}
            updatedAt={stage.updatedAt}
            deletedAt={stage.deletedAt}
            createdBy={stage.createdBy}
            updatedBy={stage.updatedBy}
            deletedBy={stage.deletedBy}
          />
        </Row>
      </ScrollArea>
    </ContentWrapper>
  )
}
