'use client'

import { useContext, useMemo } from 'react'
import { ColumnDef } from '@tanstack/react-table'

import { ReportListItem } from '@/actions/report'
import { DataTable } from '@/components/data-table/data-table'
import { DataTableBooleanCell, DataTableTextCell } from '@/components/data-table/data-table-column-cell'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import DataTableContainer from '@/components/data-table/data-table-container'
import DataTableToolbar from '@/components/data-table/data-table-toolbar'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import { fromRowSelection, getSelectColumn, toRowSelection } from '@/components/data-table/data-table-select-column'
import RelationLink from '@/components/relation-link'
import { useDataTableClient } from '@/hooks/use-data-table-client'
import { AbilityContext } from '@/contexts/ability'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { REPORT_MODULES, REPORT_TYPE_LABELS, ReportModuleKey } from '@/constants/report'

type RoleReportsTableProps = {
  data: ReportListItem[]
  value: number[]
  onChange: (codes: number[]) => void
  isLoading?: boolean
  isDisabled?: boolean
}

export default function RoleReportsTable({ data, value, onChange, isLoading, isDisabled }: RoleReportsTableProps) {
  const ability = useContext(AbilityContext)
  const canViewReport = ability.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.REPORTS)

  const columns: ColumnDef<ReportListItem>[] = [
    getSelectColumn<ReportListItem>(isDisabled),
    {
      accessorKey: 'title',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Title' />,
      cell: ({ row: { original } }) =>
        canViewReport ? (
          <RelationLink href={`/reports/${original.code}/view`}>
            <DataTableTextCell value={original.title} highlight={table.getState().globalFilter} />
          </RelationLink>
        ) : (
          <DataTableTextCell value={original.title} highlight={table.getState().globalFilter} />
        )
    },
    {
      accessorFn: (row) => REPORT_MODULES[row.moduleKey as ReportModuleKey]?.label ?? row.moduleKey,
      id: 'module',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Module' />,
      cell: ({ getValue }) => <DataTableTextCell value={getValue<string>()} highlight={table.getState().globalFilter} />
    },
    {
      accessorFn: (row) => REPORT_TYPE_LABELS[row.type],
      id: 'type',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Type' />,
      cell: ({ getValue }) => <DataTableTextCell value={getValue<string>()} />
    },
    {
      accessorKey: 'isActive',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Active' />,
      cell: ({ row: { original } }) => (
        <DataTableBooleanCell value={original.isActive} display={{ type: 'text', true: 'Yes', false: 'No' }} />
      )
    }
  ]

  //! the form value is the only copy of the ticks, two synced copies looped forever
  const rowSelection = useMemo(() => toRowSelection(value), [value])

  const { table } = useDataTableClient({
    data,
    columns,
    getRowId: (row) => String(row.code),
    enableRowSelection: !isDisabled,
    autoResetPageIndex: false,
    state: { rowSelection },
    onRowSelectionChange: (updater) =>
      onChange(fromRowSelection(typeof updater === 'function' ? updater(rowSelection) : updater).map(Number))
  })

  return (
    <DataTableContainer className='min-h-96'>
      <DataTableToolbar>
        <DataTableColumnFilterWrapper>
          <DataTableGlobalSearch table={table} isLoading={isLoading} />
        </DataTableColumnFilterWrapper>
      </DataTableToolbar>

      <DataTable table={table} isLoading={isLoading} />
    </DataTableContainer>
  )
}
