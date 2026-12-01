'use client'

import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Icons } from '@/components/icons'
import { toBadgeVariant } from '@/lib/color'
import { WordsHighlighter } from '@/components/words-highlighter'
import RelativeDate from '@/components/relative-date'
import DataTableRowActions, { DataTableRowAction } from '@/components/data-table/data-table-row-actions'

type UpdateRef = { name: string; color?: string | null } | null | undefined

type RecordUpdateCardProps = {
  prev: UpdateRef
  next: UpdateRef
  remarks?: string | null
  createdAt: Date
  createdByName?: string
  updatedAt: Date
  updatedByName?: string
  actions: DataTableRowAction[]
  isLast?: boolean
  highlight?: string
}

type MetaProps = { icon: React.ReactNode; label: string; value: React.ReactNode }

function Meta({ icon, label, value }: MetaProps) {
  return (
    <span className='flex min-w-0 items-center gap-1'>
      {icon}
      <span className='shrink-0 font-medium'>{label}:</span>
      <span className='text-foreground font-semibold'>{value || '—'}</span>
    </span>
  )
}

export default function RecordUpdateCard({
  prev,
  next,
  remarks,
  createdAt,
  createdByName,
  updatedAt,
  updatedByName,
  actions,
  isLast,
  highlight
}: RecordUpdateCardProps) {
  return (
    <div className='flex gap-3'>
      {/* //* the rail, a dot per entry with the line running on to the next */}
      <div className='flex flex-col items-center pt-4'>
        <span className='bg-primary ring-background size-2.5 shrink-0 rounded-full ring-4' />
        {!isLast && <span className='bg-border mt-1 w-px flex-1' />}
      </div>

      <Card className='mb-3 flex flex-1 flex-col gap-3 border p-4 shadow-sm ring-0 transition-all hover:border-primary hover:ring-1 hover:ring-primary'>
        <div className='flex items-start justify-between gap-3'>
          <div className='flex flex-wrap items-center gap-2'>
            {prev ? (
              <Badge variant={toBadgeVariant(prev.color)}>
                <WordsHighlighter value={prev.name} highlight={highlight} />
              </Badge>
            ) : (
              <Badge variant='outline'>None</Badge>
            )}

            <Icons.arrowRight className='text-muted-foreground size-3.5 shrink-0' />

            <Badge variant={toBadgeVariant(next?.color)}>
              <WordsHighlighter value={next?.name} highlight={highlight} />
            </Badge>
          </div>

          <div className='shrink-0'>
            <DataTableRowActions actions={actions} />
          </div>
        </div>

        {remarks ? (
          <p className='text-sm leading-3 wrap-break-word whitespace-pre-line'>
            <WordsHighlighter value={remarks} highlight={highlight} />
          </p>
        ) : (
          <p className='text-muted-foreground text-sm italic'>No remarks</p>
        )}

        {/* //* a pair stacks on a phone, sits side by side once there is room, and wraps as one group */}
        <div className='text-muted-foreground flex flex-col gap-y-1 text-[13px] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4'>
          <span className='flex flex-col items-start gap-y-1 sm:flex-row sm:items-center sm:gap-x-3'>
            <Meta icon={<Icons.clock className='size-3' />} label='Created At' value={<RelativeDate value={createdAt} />} />
            <Meta
              icon={<Icons.user className='size-3' />}
              label='Created By'
              value={createdByName && <WordsHighlighter value={createdByName} highlight={highlight} />}
            />
          </span>

          <span className='flex flex-col items-start gap-y-1 sm:flex-row sm:items-center sm:gap-x-3'>
            <Meta icon={<Icons.pencil className='size-3' />} label='Last Activity At' value={<RelativeDate value={updatedAt} />} />
            <Meta
              icon={<Icons.user className='size-3' />}
              label='Last Activity By'
              value={updatedByName && <WordsHighlighter value={updatedByName} highlight={highlight} />}
            />
          </span>
        </div>
      </Card>
    </div>
  )
}
