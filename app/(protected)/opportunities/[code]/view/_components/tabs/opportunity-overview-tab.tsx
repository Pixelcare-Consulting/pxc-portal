'use client'

import { Row } from '@/components/row'
import { Column } from '@/components/column'
import ContentWrapper from '@/components/content-wrapper'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import ReadOnlyField from '@/components/read-only-field'
import RecordMetaData from '@/components/record-meta-data'
import Copy from '@/components/copy'
import RelationLink from '@/components/relation-link'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { toBadgeVariant } from '@/lib/color'
import { formatDate } from '@/lib/utils'
import { NO_PRODUCTS_LABEL, toOpportunityValueLabel } from '@/lib/opportunity'
import OpportunityStatusBadge from '@/app/(protected)/opportunities/_components/opportunity-status-badge'
import { OpportunityDetail } from '../view-opportunity'

export default function OpportunityOverviewTab({ opportunity }: { opportunity: OpportunityDetail }) {
  const { lead, cardCode, cardName, stage } = opportunity

  const productNames =
    opportunity.products.length > 0 ? opportunity.products.map(({ product }) => product.name).join(', ') : NO_PRODUCTS_LABEL

  const toDate = (value: Date | null) => (value ? formatDate(value, 'PP') : '')

  return (
    <ContentWrapper className='h-full'>
      <ScrollArea className='min-h-0 flex-1 p-4' type='auto'>
        <Row className='w-full' gap={5}>
          <Column>
            <ReadOnlyFieldHeader title='Overview' description="Opportunity's overview information" />
            <Separator className='mt-4' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='ID' value={opportunity.code}>
              <Copy value={opportunity.code} />
            </ReadOnlyField>
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Title' value={opportunity.title} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField
              title='Business Partner'
              value={
                cardCode ? (
                  <RelationLink href={`/business-partners/${encodeURIComponent(cardCode)}/view`}>
                    {cardName ? `${cardName} (${cardCode})` : cardCode}
                  </RelationLink>
                ) : (
                  ''
                )
              }
            />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Lead' value={lead ? <RelationLink href={`/leads/${lead.code}/view`}>{lead.name}</RelationLink> : ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Contact Name' value={opportunity.contactName ?? ''} />
          </Column>

          <Column md={6} lg={9}>
            <ReadOnlyField title='Products & Services' value={productNames} />
          </Column>

          <Column>
            <ReadOnlyField title='Description' value={opportunity.description ?? ''} />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Pipeline' description='Stage, value and dates' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Stage' value={<Badge variant={toBadgeVariant(stage.color)}>{stage.name}</Badge>} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Status' value={<OpportunityStatusBadge status={stage.status} />} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Probability' value={`${stage.probability}%`} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Value' value={toOpportunityValueLabel(opportunity.value, opportunity.currency)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Expected Close Date' value={toDate(opportunity.expectedCloseDate)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Actual Close Date' value={toDate(opportunity.actualCloseDate)} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Priority' value={opportunity.priority?.name ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Source' value={opportunity.source?.name ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Owner' value={opportunity.owner.name} />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Record Meta Data' description="Opportunity's record meta data" />
          </Column>

          <RecordMetaData
            createdAt={opportunity.createdAt}
            updatedAt={opportunity.updatedAt}
            deletedAt={opportunity.deletedAt}
            createdBy={opportunity.createdBy}
            updatedBy={opportunity.updatedBy}
            deletedBy={opportunity.deletedBy}
          />
        </Row>
      </ScrollArea>
    </ContentWrapper>
  )
}
