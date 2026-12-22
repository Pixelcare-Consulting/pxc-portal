import { LeadWithInclude } from '@/actions/lead'
import RelationLink from '@/components/relation-link'
import { Badge } from '@/components/ui/badge'
import { LEAD_SAP_STATUS } from '@/constants/lead'

type LeadSapBadgeProps = { lead: Pick<LeadWithInclude, 'cardCode' | 'convertedAt'> }

export default function LeadSapBadge({ lead }: LeadSapBadgeProps) {
  const { cardCode, convertedAt } = lead

  if (!cardCode) return <Badge variant='blue'>{LEAD_SAP_STATUS.PORTAL_ONLY}</Badge>

  //* the bp module 404s sap leads, so only a customer links there
  if (!convertedAt) return <Badge variant='secondary'>SAP Lead · {cardCode}</Badge>

  return (
    <RelationLink href={`/business-partners/${encodeURIComponent(cardCode)}/view`}>
      <Badge variant='green'>Customer · {cardCode}</Badge>
    </RelationLink>
  )
}
