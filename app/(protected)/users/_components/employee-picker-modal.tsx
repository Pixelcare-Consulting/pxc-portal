'use client'

import { useEffect, useMemo } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'

import Modal from '@/components/modal'
import SapLiveBadge from '@/components/sap-live-badge'
import { DataTable } from '@/components/data-table/data-table'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import { DataTableActionsCellWrapper, DataTableTextCell } from '@/components/data-table/data-table-column-cell'
import DataTableContainer from '@/components/data-table/data-table-container'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import DataTableToolbar from '@/components/data-table/data-table-toolbar'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableRefreshButton from '@/components/data-table/data-table-refresh-button'
import { Button } from '@/components/ui/button'
import { useDataTableServer } from '@/hooks/use-data-table-server'
import { useDataTableEmployeesSvr, useEmployeeLookups } from '@/hooks/safe-actions/user-employee-profile'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import { EmployeeRow } from '@/actions/user-employee-profile'

type EmployeePickerModalProps = {
  isOpen: boolean
  dbCode: string | null
  dbName: string
  selectedEmployeeCode: string | null
  onSelect: (row: EmployeeRow) => void
  onClose: () => void
}

export default function EmployeePickerModal({ isOpen, dbCode, dbName, selectedEmployeeCode, onSelect, onClose }: EmployeePickerModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      title={
        <>
          Select Employee <SapLiveBadge />
        </>
      }
      description={`Active employees with an Employee Code in ${dbName}. Inactive employees are not listed.`}
      size='full'
      onClose={onClose}
      extendedProps={{ dialogTitleProps: { className: 'flex items-center gap-2' } }}
    >
      {/* //* mounted per open, so each company starts on a fresh table */}
      {isOpen && dbCode && (
        <EmployeePickerTable key={dbCode} dbCode={dbCode} selectedEmployeeCode={selectedEmployeeCode} onSelect={onSelect} />
      )}
    </Modal>
  )
}

type EmployeePickerTableProps = Pick<EmployeePickerModalProps, 'selectedEmployeeCode' | 'onSelect'> & { dbCode: string }

function EmployeePickerTable({ dbCode, selectedEmployeeCode, onSelect }: EmployeePickerTableProps) {
  const lookups = useEmployeeLookups(dbCode)

  const columns: ColumnDef<EmployeeRow>[] = [
    {
      accessorKey: 'EmployeeCode',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Employee Code' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.EmployeeCode ?? ''} highlight={table.getState().globalFilter} />
    },
    {
      accessorKey: 'FirstName',
      header: ({ column }) => <DataTableColumnHeader column={column} title='First Name' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.FirstName ?? ''} highlight={table.getState().globalFilter} />
    },
    {
      accessorKey: 'LastName',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Last Name' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.LastName ?? ''} highlight={table.getState().globalFilter} />
    },
    {
      accessorKey: 'DepartmentName',
      enableSorting: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Department' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.DepartmentName ?? ''} highlight={table.getState().globalFilter} />
    },
    {
      accessorKey: 'actions',
      enableSorting: false,
      enableHiding: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Actions' className='text-center' />,
      cell: ({ row: { original } }) => {
        const isSelected = !!original.EmployeeCode && original.EmployeeCode === selectedEmployeeCode

        return (
          <DataTableActionsCellWrapper>
            <Button type='button' size='sm' variant={isSelected ? 'outline' : 'default'} onClick={() => onSelect(original)}>
              {isSelected ? 'Selected' : 'Select'}
            </Button>
          </DataTableActionsCellWrapper>
        )
      }
    }
  ]

  const { table, params, setData, setRowCount, refreshKey, refreshTable } = useDataTableServer({
    columns,
    initialState: { ...DEFAULT_TABLE_INITIAL_STATE, columnPinning: { right: ['actions'] } },
    getRowId: (row) => String(row.EmployeeID)
  })

  //* fetched once per company, every table request reuses it
  const tableLookups = useMemo(() => (lookups.data ? { departments: lookups.data.departments } : undefined), [lookups.data])

  const dataTableEmployeesSvr = useDataTableEmployeesSvr(
    { ...params, dbCode, lookups: tableLookups },
    { setData, setRowCount, setPageIndex: table.setPageIndex },
    [refreshKey]
  )

  const isLoading = dataTableEmployeesSvr.isLoading
  const listError = dataTableEmployeesSvr.data.error

  //* sap failures come back as an error, not as an empty list
  useEffect(() => {
    if (listError) toast.error(listError)
  }, [listError])

  return (
    <div className='flex h-[60vh] min-h-0 flex-col'>
      <DataTableContainer>
        <DataTableToolbar>
          <DataTableColumnFilterWrapper>
            <DataTableGlobalSearch table={table} isLoading={isLoading} />
          </DataTableColumnFilterWrapper>
          <DataTableRefreshButton onRefresh={refreshTable} isLoading={isLoading} />
        </DataTableToolbar>

        <DataTable table={table} isLoading={isLoading} isServerSide />
      </DataTableContainer>
    </div>
  )
}
