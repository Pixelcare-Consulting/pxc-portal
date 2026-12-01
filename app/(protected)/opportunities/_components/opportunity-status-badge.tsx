import { Badge } from '@/components/ui/badge'
import { OPPORTUNITY_STATUS_OPTIONS } from '@/lib/opportunity'
import type { OpportunityStatus } from '@/prisma/generated/client'

const STATUS_VARIANTS = { OPEN: 'blue', WON: 'green', LOST: 'red' } as const

export default function OpportunityStatusBadge({ status }: { status: OpportunityStatus }) {
  const label = OPPORTUNITY_STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status

  return <Badge variant={STATUS_VARIANTS[status]}>{label}</Badge>
}
