'use client'

import { useMemo } from 'react'
import { ColumnDef } from '@tanstack/react-table'

import { SapDatabase } from '@/prisma/generated/client'
import { DataTable } from '@/components/data-table/data-table'
import { DataTableTextCell } from '@/components/data-table/data-table-column-cell'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import DataTableContainer from '@/components/data-table/data-table-container'
import DataTableToolbar from '@/components/data-table/data-table-toolbar'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import { fromRowSelection, getSelectColumn, toRowSelection } from '@/components/data-table/data-table-select-column'
import { useDataTableClient } from '@/hooks/use-data-table-client'

type RoleSapDatabasesTableProps = {
  data: SapDatabase[]
  value: string[]
  onChange: (dbCodes: string[]) => void
  isLoading?: boolean
  isDisabled?: boolean
}

//* active databases only, a link to an inactive one is kept by upsertRole without showing here
export default function RoleSapDatabasesTable({ data, value, onChange, isLoading, isDisabled }: RoleSapDatabasesTableProps) {
  const columns: ColumnDef<SapDatabase>[] = [
    getSelectColumn<SapDatabase>(isDisabled),
    {
      accessorKey: 'name',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Name' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.name} highlight={table.getState().globalFilter} />
    },
    {
      accessorKey: 'dbCode',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Database' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.dbCode} highlight={table.getState().globalFilter} />
    }
  ]

  //! the form value is the only copy of the ticks, two synced copies looped forever
  const rowSelection = useMemo(() => toRowSelection(value), [value])

  const { table } = useDataTableClient({
    data,
    columns,
    getRowId: (row) => row.dbCode,
    enableRowSelection: !isDisabled,
    autoResetPageIndex: false,
    state: { rowSelection },
    onRowSelectionChange: (updater) => onChange(fromRowSelection(typeof updater === 'function' ? updater(rowSelection) : updater))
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
