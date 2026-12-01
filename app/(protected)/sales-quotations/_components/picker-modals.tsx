'use client'

import { useEffect } from 'react'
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
import { useDataTableQuotationBpsSvr, useDataTableGLAccountsSvr, useDataTableSalesItemsSvr } from '@/hooks/safe-actions/sales-quotation'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import { QuotationBpPickerRow, ItemPickerRow } from '@/actions/sales-quotation'
import { BusinessPartnerPickerRow } from '@/actions/opportunity'
import { useDataTableBusinessPartnerPickerSvr } from '@/hooks/safe-actions/opportunity'
import { SapGLAccount } from '@/types/sap'
import { SafeActionHook } from '@/types/safe-action'
import { DataTableParams } from '@/schema/data-table'
import { CARD_TYPE_OPTIONS, toCurrencyLabel, toOptionLabel } from '@/constants/business-partner'

//* format turns a raw sap value into its label, e.g. '##' to All Currencies
type PickerColumn<T> = { key: keyof T & string; title: string; format?: (value: any) => string | null }

type PickerTableProps<T> = {
  columns: PickerColumn<T>[]
  rowId: (row: T) => string
  selectedId: string | null
  onSelect: (row: T) => void
  useRows: (params: DataTableParams, hook: SafeActionHook, isEnabled: boolean) => { isLoading: boolean; data: { error: string | null } }
}

//* a live sap table with one select button per row
function PickerTable<T>({ columns, rowId, selectedId, onSelect, useRows }: PickerTableProps<T>) {
  const tableColumns: ColumnDef<T>[] = [
    ...columns.map((col): ColumnDef<T> => ({
      accessorKey: col.key,
      header: ({ column }) => <DataTableColumnHeader column={column} title={col.title} />,
      cell: ({ row: { original } }) => (
        <DataTableTextCell
          value={(col.format ? col.format(original[col.key]) : (original[col.key] as string | null)) ?? ''}
          highlight={table.getState().globalFilter}
        />
      )
    })),
    {
      accessorKey: 'actions',
      enableSorting: false,
      enableHiding: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Actions' className='text-center' />,
      cell: ({ row: { original } }) => {
        const isSelected = rowId(original) === selectedId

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

  const { table, params, setData, setRowCount, refreshTable } = useDataTableServer({
    columns: tableColumns,
    initialState: { ...DEFAULT_TABLE_INITIAL_STATE, columnPinning: { right: ['actions'] } },
    getRowId: rowId
  })

  const rows = useRows(params, { setData, setRowCount, setPageIndex: table.setPageIndex }, true)

  //* sap failures come back as an error, not as an empty list
  useEffect(() => {
    if (rows.data.error) toast.error(rows.data.error)
  }, [rows.data.error])

  return (
    <div className='flex h-[60vh] min-h-0 flex-col'>
      <DataTableContainer>
        <DataTableToolbar>
          <DataTableColumnFilterWrapper>
            <DataTableGlobalSearch table={table} isLoading={rows.isLoading} />
          </DataTableColumnFilterWrapper>
          <DataTableRefreshButton onRefresh={refreshTable} isLoading={rows.isLoading} />
        </DataTableToolbar>

        <DataTable table={table} isLoading={rows.isLoading} isServerSide />
      </DataTableContainer>
    </div>
  )
}

type PickerModalProps<T> = { isOpen: boolean; selectedCode: string | null; onSelect: (row: T) => void; onClose: () => void }

export function QuotationBpPickerModal({ isOpen, selectedCode, onSelect, onClose }: PickerModalProps<QuotationBpPickerRow>) {
  return (
    <Modal
      isOpen={isOpen}
      title={
        <>
          Select Business Partner <SapLiveBadge />
        </>
      }
      description='Active customers and leads in SAP. Inactive and frozen ones are not listed.'
      size='full'
      onClose={onClose}
      extendedProps={{ dialogTitleProps: { className: 'flex items-center gap-2' } }}
    >
      {isOpen && (
        <PickerTable<QuotationBpPickerRow>
          columns={[
            { key: 'CardCode', title: 'Code' },
            { key: 'CardName', title: 'Name' },
            { key: 'CardType', title: 'BP Type', format: (value) => toOptionLabel(CARD_TYPE_OPTIONS, value) },
            { key: 'Currency', title: 'Currency', format: toCurrencyLabel }
          ]}
          rowId={(row) => row.CardCode}
          selectedId={selectedCode}
          onSelect={onSelect}
          useRows={useDataTableQuotationBpsSvr}
        />
      )}
    </Modal>
  )
}

export function ItemPickerModal({ isOpen, selectedCode, onSelect, onClose }: PickerModalProps<ItemPickerRow>) {
  return (
    <Modal
      isOpen={isOpen}
      title={
        <>
          Select Item <SapLiveBadge />
        </>
      }
      description='Active sales items in SAP. Inactive, frozen and non-sales items are not listed.'
      size='full'
      onClose={onClose}
      extendedProps={{ dialogTitleProps: { className: 'flex items-center gap-2' } }}
    >
      {isOpen && (
        <PickerTable<ItemPickerRow>
          columns={[
            { key: 'ItemCode', title: 'Item No.' },
            { key: 'ItemName', title: 'Description' }
          ]}
          rowId={(row) => row.ItemCode}
          selectedId={selectedCode}
          onSelect={onSelect}
          useRows={useDataTableSalesItemsSvr}
        />
      )}
    </Modal>
  )
}

export function GLAccountPickerModal({ isOpen, selectedCode, onSelect, onClose }: PickerModalProps<SapGLAccount>) {
  return (
    <Modal
      isOpen={isOpen}
      title={
        <>
          Select G/L Account <SapLiveBadge />
        </>
      }
      description='Active postable G/L accounts in SAP. Title and inactive accounts are not listed.'
      size='full'
      onClose={onClose}
      extendedProps={{ dialogTitleProps: { className: 'flex items-center gap-2' } }}
    >
      {isOpen && (
        <PickerTable<SapGLAccount>
          columns={[
            { key: 'Code', title: 'Account Code' },
            { key: 'Name', title: 'Account Name' }
          ]}
          rowId={(row) => row.Code}
          selectedId={selectedCode}
          onSelect={onSelect}
          useRows={useDataTableGLAccountsSvr}
        />
      )}
    </Modal>
  )
}

export function BusinessPartnerPickerModal({ isOpen, selectedCode, onSelect, onClose }: PickerModalProps<BusinessPartnerPickerRow>) {
  return (
    <Modal
      isOpen={isOpen}
      title={
        <>
          Select Business Partner <SapLiveBadge />
        </>
      }
      description='Active customers and suppliers in SAP. Leads come from the portal.'
      size='full'
      onClose={onClose}
      extendedProps={{ dialogTitleProps: { className: 'flex items-center gap-2' } }}
    >
      {isOpen && (
        <PickerTable<BusinessPartnerPickerRow>
          columns={[
            { key: 'CardCode', title: 'Code' },
            { key: 'CardName', title: 'Name' },
            { key: 'CardType', title: 'BP Type', format: (value) => toOptionLabel(CARD_TYPE_OPTIONS, value) },
            { key: 'Currency', title: 'Currency', format: toCurrencyLabel }
          ]}
          rowId={(row) => row.CardCode}
          selectedId={selectedCode}
          onSelect={onSelect}
          useRows={useDataTableBusinessPartnerPickerSvr}
        />
      )}
    </Modal>
  )
}
