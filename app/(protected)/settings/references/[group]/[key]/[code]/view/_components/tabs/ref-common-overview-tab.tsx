'use client'

import { Row } from '@/components/row'
import { getUserByCode } from '@/actions/user'
import { Column } from '@/components/column'
import ContentWrapper from '@/components/content-wrapper'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import { Separator } from '@/components/ui/separator'
import ReadOnlyField from '@/components/read-only-field'
import Copy from '@/components/copy'
import RecordMetaData from '@/components/record-meta-data'
import { ScrollArea } from '@/components/ui/scroll-area'
import { getRefCommonByCode } from '@/actions/references'
import { RefCommonMappingValue } from '@/types/references'
import { Badge } from '@/components/ui/badge'
import { formatBadgeColorLabel, toBadgeVariant } from '@/lib/color'
import pluralize from 'pluralize'

type RefCommonOverviewTabProps = {
  refCommonObj: RefCommonMappingValue
  refCommon: NonNullable<Awaited<ReturnType<typeof getRefCommonByCode>>>
}

export default function RefCommonOverviewTab({ refCommonObj, refCommon }: RefCommonOverviewTabProps) {
  const SINGULAR_TITLE = pluralize.singular(refCommonObj.title).toLowerCase()

  return (
    <ContentWrapper className='h-full'>
      <ScrollArea className='min-h-0 flex-1 p-4' type='auto'>
        <Row className='w-full' gap={5}>
          <Column>
            <ReadOnlyFieldHeader title={refCommonObj.title} description={`Details of the ${SINGULAR_TITLE}`} />
            <Separator className='mt-4' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Code' value={refCommon.code} description='Code must be unique for this reference type'>
              <Copy value={refCommon.code} />
            </ReadOnlyField>
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Name' value={refCommon.name} />
          </Column>

          <Column md={6}>
            <ReadOnlyField title='Description' value={refCommon.description} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Order' value={refCommon.sortOrder} description='Change it with Reorder on the list' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField
              title='Color'
              description='Color of badge when displayed'
              value={
                refCommon.color ? <Badge variant={toBadgeVariant(refCommon.color)}>{formatBadgeColorLabel(refCommon.color)}</Badge> : ''
              }
            />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Settings' description={`Configure the ${SINGULAR_TITLE}'s settings`} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Active' value={refCommon.isActive ? 'Yes' : 'No'} description={`Is this ${SINGULAR_TITLE} active?`} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField
              title='Default'
              value={refCommon.isDefault ? 'Yes' : 'No'}
              description={`Is this ${SINGULAR_TITLE} default? Only 1 default per reference type`}
            />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='System' value={refCommon.isSystem ? 'Yes' : 'No'} description='System predefined reference' />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Record Meta Data' description={`${refCommonObj.title} record meta data`} />
          </Column>

          <RecordMetaData
            createdAt={refCommon.createdAt}
            updatedAt={refCommon.updatedAt}
            deletedAt={refCommon.deletedAt}
            createdBy={refCommon.createdBy}
            updatedBy={refCommon.updatedBy}
            deletedBy={refCommon.deletedBy}
          />
        </Row>
      </ScrollArea>
    </ContentWrapper>
  )
}
