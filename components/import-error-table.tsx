'use client'

import { useMemo } from 'react'
import { ColumnDef } from '@tanstack/react-table'

import { DataTable } from '@/components/data-table/data-table'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import DataTableContainer from '@/components/data-table/data-table-container'
import { DataTableTextCell } from '@/components/data-table/data-table-column-cell'
import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { useDataTableClient } from '@/hooks/use-data-table-client'
import { ImportError } from '@/types/import'

type ImportErrorTableRow = {
  id: string
  rowNumber: number
  field: string
  message: string
  count: number
  subRows?: ImportErrorTableRow[]
}

type ImportErrorTableProps = {
  errors: ImportError[]
}

const columns: ColumnDef<ImportErrorTableRow>[] = [
  {
    accessorKey: 'rowNumber',
    header: ({ column }) => <DataTableColumnHeader column={column} title='Row #' />,
    cell: ({ row }) => {
      //* sub-rows only fill field and message
      if (row.depth > 0) return null

      const { rowNumber, count } = row.original
      const isExpanded = row.getIsExpanded()

      return (
        <Button type='button' variant='ghost' size='sm' onClick={row.getToggleExpandedHandler()}>
          {isExpanded ? <Icons.down className='size-4' /> : <Icons.right className='size-4' />}
          <span className='font-medium'>Row {rowNumber}</span>
          <span className='text-muted-foreground text-xs'>
            {count} {count === 1 ? 'error' : 'errors'}
          </span>
        </Button>
      )
    },
    enableSorting: false
  },
  {
    accessorKey: 'field',
    header: ({ column }) => <DataTableColumnHeader column={column} title='Field' />,
    cell: ({ row }) => (row.depth > 0 ? <DataTableTextCell value={row.original.field} isWrap /> : null),
    maxSize: 200,
    enableSorting: false
  },
  {
    accessorKey: 'message',
    header: ({ column }) => <DataTableColumnHeader column={column} title='Message' />,
    cell: ({ row }) => (row.depth > 0 ? <DataTableTextCell value={row.original.message} isWrap /> : null),
    minSize: 200,
    maxSize: 400,
    enableSorting: false
  }
]

export default function ImportErrorTable({ errors }: ImportErrorTableProps) {
  //* each entry becomes a sub-row under its row
  const data = useMemo<ImportErrorTableRow[]>(
    () =>
      errors.map(({ rowNumber, entries }) => ({
        id: `row-${rowNumber}`,
        rowNumber,
        field: '',
        message: '',
        count: entries.length,
        subRows: entries.map((entry, i) => ({ id: `row-${rowNumber}-${i}`, rowNumber, ...entry, count: 0 }))
      })),
    [errors]
  )

  const { table } = useDataTableClient({
    data,
    columns,
    getRowId: (row) => row.id,
    getSubRows: (row) => row.subRows,
    filterFromLeafRows: true,
    //* page by row, so an expanded row keeps all its errors on the same page
    paginateExpandedRows: false
  })

  return (
    <DataTableContainer className='h-[420px] flex-none'>
      <DataTableGlobalSearch table={table} />
      <DataTable table={table} />
    </DataTableContainer>
  )
}
