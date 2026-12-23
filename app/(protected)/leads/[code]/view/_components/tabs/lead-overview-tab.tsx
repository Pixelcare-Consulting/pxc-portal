'use client'

import { useMemo } from 'react'

import { LeadWithInclude } from '@/actions/lead'
import { OpportunityRow } from '@/actions/opportunity'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import ContentWrapper from '@/components/content-wrapper'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import ReadOnlyField from '@/components/read-only-field'
import RecordMetaData from '@/components/record-meta-data'
import Copy from '@/components/copy'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toBadgeVariant } from '@/lib/color'
import { formatDate } from '@/lib/utils'
import { NO_PRODUCTS_LABEL, toLeadPipeline, toOpportunityValueLabel } from '@/lib/opportunity'

type LeadOverviewTabProps = { lead: LeadWithInclude; opportunities: OpportunityRow[] }

export default function LeadOverviewTab({ lead, opportunities }: LeadOverviewTabProps) {
  const pipeline = useMemo(() => toLeadPipeline(opportunities), [opportunities])

  //* every product any opportunity discusses, listed once
  const productNames = useMemo(() => {
    const names = new Set(opportunities.flatMap((opportunity) => opportunity.products.map(({ product }) => product.name)))
    return names.size > 0 ? Array.from(names).join(', ') : NO_PRODUCTS_LABEL
  }, [opportunities])

  return (
    <ContentWrapper className='h-full'>
      <ScrollArea className='min-h-0 flex-1 p-4' type='auto'>
        <Row className='w-full' gap={5}>
          <Column>
            <ReadOnlyFieldHeader title='Overview' description="Lead's overview information" />
            <Separator className='mt-4' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='ID' value={lead.code}>
              <Copy value={lead.code} />
            </ReadOnlyField>
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='SAP Code' value={lead.cardCode ?? ''}>
              {lead.cardCode && <Copy value={lead.cardCode} />}
            </ReadOnlyField>
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Legacy ID' value={lead.legacyCode ?? ''}>
              {lead.legacyCode && <Copy value={lead.legacyCode} />}
            </ReadOnlyField>
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Name' value={lead.name} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Contact Name' value={lead.contactName ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Contact Position' value={lead.contactPosition ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Industry' value={lead.industry?.name ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Email' value={lead.email ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Website' value={lead.website ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Tel 1' value={lead.tel1 ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Tel 2' value={lead.tel2 ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Mobile Phone' value={lead.mobilePhone ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Preferred Contact Method' value={lead.preferredContactMethod?.name ?? ''} />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Address' description="The lead's main address" />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Address Name' value={lead.addressName ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Street / PO Box' value={lead.street ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Block' value={lead.block ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='City' value={lead.city ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Country/Region' value={lead.country ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='State' value={lead.state ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Zip Code' value={lead.zipCode ?? ''} />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Tracking' description='Where the lead stands and who owns it' />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Stage' value={<Badge variant={toBadgeVariant(lead.stage.color)}>{lead.stage.name}</Badge>} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Source' value={lead.source?.name ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Priority' value={lead.priority?.name ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Handled By' value={lead.handledBy?.name ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Sales Employee' value={lead.salesPersonName ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Freelance Partner' value={lead.freelancePartner ?? ''} />
          </Column>

          <Column md={6} lg={3}>
            <ReadOnlyField title='Converted At' value={lead.convertedAt ? formatDate(lead.convertedAt) : ''} />
          </Column>

          <Column md={6} lg={6}>
            <ReadOnlyField title='Main Problem To Solve' value={lead.mainProblemToSolve ?? ''} />
          </Column>

          <Column md={6} lg={6}>
            <ReadOnlyField title='Remark' value={lead.remark ?? ''} />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Pipeline' description="Added up from the lead's opportunities, one row per currency" />
          </Column>

          <Column>
            <div className='rounded-md border'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Currency</TableHead>
                    <TableHead>Open</TableHead>
                    <TableHead>Won</TableHead>
                    <TableHead>Deals</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {pipeline.length > 0 ? (
                    pipeline.map((row) => (
                      <TableRow key={row.currency || 'none'}>
                        <TableCell className='font-medium'>{row.currency || '-'}</TableCell>
                        <TableCell>{toOpportunityValueLabel(row.open)}</TableCell>
                        <TableCell>{toOpportunityValueLabel(row.won)}</TableCell>
                        <TableCell className='text-muted-foreground'>
                          {row.openCount} open · {row.wonCount} won · {row.lostCount} lost
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={4} className='text-muted-foreground text-center'>
                        No opportunities yet
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Column>

          <Column>
            <ReadOnlyField title='Products & Services' value={productNames} />
          </Column>

          <Column>
            <Separator className='mt-3 mb-4' />
            <ReadOnlyFieldHeader title='Record Meta Data' description="Lead's record meta data" />
          </Column>

          <RecordMetaData
            createdAt={lead.createdAt}
            updatedAt={lead.updatedAt}
            deletedAt={lead.deletedAt}
            createdBy={lead.createdBy}
            updatedBy={lead.updatedBy}
            deletedBy={lead.deletedBy}
          />
        </Row>
      </ScrollArea>
    </ContentWrapper>
  )
}
