'use client'

import { ColumnDef, RowSelectionState } from '@tanstack/react-table'

import { Checkbox } from '@/components/ui/checkbox'

//* leading checkbox column, the header picks every row, not just the page
export function getSelectColumn<TData>(isDisabled = false): ColumnDef<TData> {
  return {
    id: 'select',
    enableSorting: false,
    enableHiding: false,
    size: 40,
    header: ({ table }) => (
      <Checkbox
        aria-label='Select all'
        disabled={isDisabled}
        checked={table.getIsAllRowsSelected() ? true : table.getIsSomeRowsSelected() ? 'indeterminate' : false}
        onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label='Select row'
        disabled={isDisabled || !row.getCanSelect()}
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
      />
    )
  }
}

//* row ids to tanstack's selection map
export function toRowSelection(ids: (string | number)[]): RowSelectionState {
  return Object.fromEntries(ids.map((id) => [String(id), true]))
}

//* ticked ids from tanstack's selection map
export function fromRowSelection(selection: RowSelectionState): string[] {
  return Object.keys(selection).filter((id) => selection[id])
}
