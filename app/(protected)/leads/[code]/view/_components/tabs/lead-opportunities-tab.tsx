'use client'

import { useRouter } from 'nextjs-toploader/app'
import { ColumnDef } from '@tanstack/react-table'

import { OpportunityRow } from '@/actions/opportunity'
import { useDataTableClient } from '@/hooks/use-data-table-client'
import ContentWrapper from '@/components/content-wrapper'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { DataTable } from '@/components/data-table/data-table'
import {
  DataTableActionsCellWrapper,
  DataTableDateCell,
  DataTableNumberCell,
  DataTableTextCell
} from '@/components/data-table/data-table-column-cell'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import DataTableContainer from '@/components/data-table/data-table-container'
import DataTableToolbar from '@/components/data-table/data-table-toolbar'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import CanView from '@/components/rbac/can-view'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { toBadgeVariant } from '@/lib/color'
import { toOpportunityValueLabel } from '@/lib/opportunity'
import OpportunityStatusBadge from '@/app/(protected)/opportunities/_components/opportunity-status-badge'

type LeadOpportunitiesTabProps = { opportunities: OpportunityRow[] }

export default function LeadOpportunitiesTab({ opportunities }: LeadOpportunitiesTabProps) {
  const router = useRouter()

  const columns: ColumnDef<OpportunityRow>[] = [
    {
      accessorKey: 'code',
      header: ({ column }) => <DataTableColumnHeader column={column} title='ID' />,
      cell: ({ row: { original } }) => <DataTableNumberCell value={original.code} highlight={table.getState().globalFilter} />
    },
    {
      accessorKey: 'title',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Title' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.title} highlight={table.getState().globalFilter} />
    },
    {
      id: 'stageName',
      accessorFn: (row) => row.stage.name,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Stage' />,
      cell: ({ row: { original } }) => <Badge variant={toBadgeVariant(original.stage.color)}>{original.stage.name}</Badge>
    },
    {
      id: 'status',
      accessorFn: (row) => row.stage.status,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Status' />,
      cell: ({ row: { original } }) => <OpportunityStatusBadge status={original.stage.status} />
    },
    {
      id: 'value',
      accessorFn: (row) => Number(row.value ?? 0),
      header: ({ column }) => <DataTableColumnHeader column={column} title='Value' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={toOpportunityValueLabel(original.value, original.currency)} />
    },
    {
      accessorKey: 'expectedCloseDate',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Expected Close' />,
      cell: ({ row: { original } }) =>
        original.expectedCloseDate ? <DataTableDateCell value={original.expectedCloseDate} formatStr='MMM d, yyyy' /> : null
    },
    {
      accessorKey: 'actions',
      enableSorting: false,
      enableHiding: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Actions' className='text-center' />,
      cell: ({ row: { original } }) => (
        <DataTableActionsCellWrapper>
          <CanView subject={PERMISSIONS_CODES.OPPORTUNITIES} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
            <TooltipWrapper label='View'>
              <Button variant='ghost' size='icon-sm' onClick={() => router.push(`/opportunities/${original.code}/view`)}>
                <Icons.eye className='text-muted-foreground size-4' />
              </Button>
            </TooltipWrapper>
          </CanView>
        </DataTableActionsCellWrapper>
      )
    }
  ]

  const { table } = useDataTableClient({ data: opportunities, columns, getRowId: (row) => row.id })

  return (
    <ContentWrapper className='h-full'>
      <DataTableContainer>
        <DataTableToolbar>
          <DataTableColumnFilterWrapper>
            <DataTableGlobalSearch table={table} />
          </DataTableColumnFilterWrapper>
        </DataTableToolbar>

        <DataTable table={table} />
      </DataTableContainer>
    </ContentWrapper>
  )
}
