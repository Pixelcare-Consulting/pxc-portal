import { Badge } from '@/components/ui/badge'
import { QuotationStatus } from '@/constants/sales-quotation'

const VARIANTS: Record<QuotationStatus, 'default' | 'secondary' | 'destructive'> = {
  Open: 'default',
  Closed: 'secondary',
  Cancelled: 'destructive'
}

export default function QuotationStatusBadge({ status }: { status: QuotationStatus }) {
  return <Badge variant={VARIANTS[status]}>{status}</Badge>
}
