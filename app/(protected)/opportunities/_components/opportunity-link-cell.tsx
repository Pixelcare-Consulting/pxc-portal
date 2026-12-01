import { OpportunityRow } from '@/actions/opportunity'
import RelationLink from '@/components/relation-link'
import { DataTableTextCell } from '@/components/data-table/data-table-column-cell'

type OpportunityLink = Pick<OpportunityRow, 'cardCode' | 'cardName' | 'lead'>

//* a customer or supplier wins over the lead, a converted lead's deals belong to its customer
export function toOpportunityLinkLabel({ cardCode, cardName, lead }: OpportunityLink) {
  if (cardCode) return cardName ? `${cardName} (${cardCode})` : cardCode
  return lead?.name ?? ''
}

export default function OpportunityLinkCell({ opportunity, highlight }: { opportunity: OpportunityLink; highlight?: string }) {
  const { cardCode, lead } = opportunity
  const label = toOpportunityLinkLabel(opportunity)

  if (cardCode) {
    return (
      <RelationLink href={`/business-partners/${encodeURIComponent(cardCode)}/view`}>
        <DataTableTextCell value={label} highlight={highlight} />
      </RelationLink>
    )
  }

  if (lead) {
    return (
      <RelationLink href={`/leads/${lead.code}/view`}>
        <DataTableTextCell value={label} highlight={highlight} />
      </RelationLink>
    )
  }

  return null
}
