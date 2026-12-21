import { Badge } from '@/components/ui/badge'
import { DocumentStatus } from '@/constants/sales-document'

//* solid fills only
const VARIANTS: Record<DocumentStatus, 'default' | 'slate' | 'red'> = {
  Open: 'default',
  Closed: 'slate',
  Cancelled: 'red'
}

//* a sales quotation or sales order status
export default function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return <Badge variant={VARIANTS[status]}>{status}</Badge>
}
