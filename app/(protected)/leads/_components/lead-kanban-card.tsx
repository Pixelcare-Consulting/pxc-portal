'use client'

import { formatDistanceToNow } from 'date-fns'

import { LeadWithInclude } from '@/actions/lead'
import { Badge } from '@/components/ui/badge'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import DataTableRowActions, { DataTableRowAction } from '@/components/data-table/data-table-row-actions'
import { toBadgeVariant } from '@/lib/color'
import { cn } from '@/lib/utils'
import { SOFT_DELETED_ROW_CLASS_NAME } from '@/lib/data-table'
import { LEAD_SAP_STATUS } from '@/constants/lead'

type LeadKanbanCardProps = {
  lead: LeadWithInclude
  actions: DataTableRowAction[]
}

export default function LeadKanbanCard({ lead, actions }: LeadKanbanCardProps) {
  const { code, name, handledBy, priority, cardCode, convertedAt, updatedAt, deletedAt } = lead

  return (
    <div className={cn('flex flex-col gap-1.5', deletedAt && SOFT_DELETED_ROW_CLASS_NAME)}>
      <div className='flex min-w-0 items-start gap-1'>
        {convertedAt && (
          <TooltipWrapper label='Converted leads are read-only'>
            <Icons.lock className='mt-0.5 size-3 shrink-0' />
          </TooltipWrapper>
        )}

        <TooltipWrapper label={name}>
          <span className='min-w-0 flex-1 truncate text-[13px] leading-tight font-semibold'>{name}</span>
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

      <div className='flex items-center justify-between gap-2'>
        <div className='flex min-w-0 items-center gap-1 text-[11px]'>
          <Icons.user className='size-3 shrink-0' />

          <TooltipWrapper label={handledBy?.name ?? 'Unassigned'}>
            <span className={cn('truncate', !handledBy && 'italic')}>{handledBy?.name ?? 'Unassigned'}</span>
          </TooltipWrapper>
        </div>

        {priority && (
          <Badge variant={toBadgeVariant(priority.color)} className='h-[18px] shrink-0 rounded px-1.5 text-[10px]'>
            {priority.name}
          </Badge>
        )}
      </div>

      <div className='text-muted-foreground flex items-center justify-between gap-2 border-t pt-1.5 text-[10px]'>
        <div className='flex min-w-0 items-center gap-1.5'>
          <span>#{code}</span>

          {!cardCode && (
            <Badge variant='blue' className='h-[18px] shrink-0 rounded px-1.5 text-[10px]'>
              {LEAD_SAP_STATUS.PORTAL_ONLY}
            </Badge>
          )}
        </div>

        <span className='whitespace-nowrap'>Updated {formatDistanceToNow(new Date(updatedAt), { addSuffix: true })}</span>
      </div>
    </div>
  )
}
