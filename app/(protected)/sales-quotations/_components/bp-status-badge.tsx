import { BpStatus } from '@/lib/business-partner'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

//* sap's active or inactive status, the advanced dates and remarks show on hover
export default function BpStatusBadge({ status }: { status: BpStatus }) {
  const badge = <Badge variant={status.isActive ? 'default' : 'destructive'}>{status.label}</Badge>
  const note = [status.detail, status.remarks].filter(Boolean).join('. ')

  if (!note) return badge

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className='inline-flex cursor-help'>{badge}</span>
      </TooltipTrigger>
      <TooltipContent>{note}</TooltipContent>
    </Tooltip>
  )
}
