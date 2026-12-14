'use client'

import { formatDistanceToNow, isBefore, startOfToday } from 'date-fns'

import { OpportunityRow } from '@/actions/opportunity'
import { Badge } from '@/components/ui/badge'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import DataTableRowActions, { DataTableRowAction } from '@/components/data-table/data-table-row-actions'
import { toBadgeVariant } from '@/lib/color'
import { toOpportunityValueLabel } from '@/lib/opportunity'
import { cn, formatDate } from '@/lib/utils'
import { SOFT_DELETED_ROW_CLASS_NAME } from '@/lib/data-table'

//* chips shown before the rest fold into +N
const MAX_PRODUCT_CHIPS = 3

type OpportunityKanbanCardProps = {
  opportunity: OpportunityRow
  isClosed: boolean //* from the column's stage, the row's own stage is stale after a drop
  actions: DataTableRowAction[]
}

export default function OpportunityKanbanCard({ opportunity, isClosed, actions }: OpportunityKanbanCardProps) {
  const {
    title,
    cardCode,
    cardName,
    lead,
    products,
    value,
    currency,
    priority,
    owner,
    expectedCloseDate,
    actualCloseDate,
    updatedAt,
    deletedAt
  } = opportunity

  //* a closed deal shows when it closed, an open one when it should
  const closeDate = isClosed ? actualCloseDate : expectedCloseDate
  const isOverdue = !isClosed && !!expectedCloseDate && isBefore(new Date(expectedCloseDate), startOfToday())

  const linkName = cardCode ? (cardName ?? cardCode) : (lead?.name ?? '')
  const productNames = products.map(({ product }) => product.name)
  const shownProducts = productNames.slice(0, MAX_PRODUCT_CHIPS)
  const otherProducts = productNames.slice(MAX_PRODUCT_CHIPS)

  return (
    <div className={cn('flex flex-col gap-1.5', deletedAt && SOFT_DELETED_ROW_CLASS_NAME)}>
      <div className='flex min-w-0 items-start gap-1'>
        <TooltipWrapper label={title}>
          <span className='min-w-0 flex-1 truncate text-[13px] leading-tight font-semibold'>{title}</span>
        </TooltipWrapper>

        {/* //! stop here, the menu sits inside a link card and its portal still bubbles to it */}
        <div
          className='-mt-1 -mr-1.5 shrink-0'
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <DataTableRowActions actions={actions} />
        </div>
      </div>

      {linkName && (
        <div className='-mt-1 flex min-w-0 items-center gap-1'>
          <span className='bg-muted shrink-0 rounded px-1 text-[9px] font-medium'>{cardCode ? 'BP' : 'Lead'}</span>
          <TooltipWrapper label={linkName}>
            <span className='truncate text-[11px] font-medium'>{linkName}</span>
          </TooltipWrapper>
        </div>
      )}

      {productNames.length > 0 ? (
        <div className='flex flex-wrap gap-1'>
          {shownProducts.map((name) => (
            <TooltipWrapper key={name} label={name}>
              <span className='bg-muted/50 max-w-[110px] truncate rounded border px-1.5 py-px text-[10px]'>{name}</span>
            </TooltipWrapper>
          ))}

          {otherProducts.length > 0 && (
            <TooltipWrapper
              label={
                <div className='flex flex-col text-xs'>
                  {otherProducts.map((name) => (
                    <span key={name}>{name}</span>
                  ))}
                </div>
              }
            >
              <span className='bg-muted/50 rounded border px-1.5 py-px text-[10px] font-medium'>+{otherProducts.length}</span>
            </TooltipWrapper>
          )}
        </div>
      ) : (
        <span className='text-muted-foreground text-[10px]'>No products</span>
      )}

      <div className='flex items-center justify-between gap-2'>
        <span className='truncate text-xs font-medium tabular-nums'>{toOpportunityValueLabel(value, currency) || '—'}</span>

        {priority && (
          <Badge variant={toBadgeVariant(priority.color)} className='h-[18px] shrink-0 rounded px-1.5 text-[10px]'>
            {priority.name}
          </Badge>
        )}
      </div>

      {/* //* owner and close date wrap on a narrow card, the updated time stays on one line */}
      <div className='text-muted-foreground flex items-center justify-between gap-3 border-t pt-1.5 text-[10px]'>
        <div className='flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5'>
          <span className='flex max-w-full min-w-0 items-center gap-1'>
            <Icons.user className='size-3 shrink-0' />
            <TooltipWrapper label={owner.name}>
              <span className='truncate'>{owner.name}</span>
            </TooltipWrapper>
          </span>

          {closeDate && (
            <TooltipWrapper label={isOverdue ? 'Expected close date has passed' : isClosed ? 'Actual close date' : 'Expected close date'}>
              <span className={cn('flex shrink-0 items-center gap-1', isOverdue && 'text-destructive font-medium')}>
                <Icons.calendar className='size-3 shrink-0' />
                {isClosed ? 'Closed' : 'Exp. close'} {formatDate(closeDate, 'MMM d, yyyy')}
              </span>
            </TooltipWrapper>
          )}
        </div>

        <span className='shrink-0 whitespace-nowrap'>{formatDistanceToNow(new Date(updatedAt), { addSuffix: true })}</span>
      </div>
    </div>
  )
}
