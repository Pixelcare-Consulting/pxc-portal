'use client'

import { ReactNode, useEffect } from 'react'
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
import { useDataTableGLAccountsSvr } from '@/hooks/safe-actions/sales-quotation'
import { useDataTableSalesBpsSvr } from '@/hooks/safe-actions/business-partner'
import { useDataTableSalesItemsSvr } from '@/hooks/safe-actions/item'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import { SalesBpPickerRow } from '@/actions/business-partner'
import { ItemPickerRow } from '@/actions/item'
import { BusinessPartnerPickerRow, OpportunityRow } from '@/actions/opportunity'
import { useDataTableBusinessPartnerPickerSvr, useDataTableOpportunityPickerSvr } from '@/hooks/safe-actions/opportunity'
import { Badge } from '@/components/ui/badge'
import { NO_PRODUCTS_LABEL, toOpportunityValueLabel } from '@/lib/opportunity'
import { toOpportunityLinkLabel } from '@/app/(protected)/opportunities/_components/opportunity-link-cell'
import OpportunityStatusBadge from '@/app/(protected)/opportunities/_components/opportunity-status-badge'
import { LeadWithInclude } from '@/actions/lead'
import { useDataTableLeadPickerSvr } from '@/hooks/safe-actions/lead'
import { toBadgeVariant } from '@/lib/color'
import { SapGLAccount } from '@/types/sap'
import { SafeActionHook } from '@/types/safe-action'
import { DataTableParams } from '@/schema/data-table'
import { CARD_TYPE_OPTIONS, toCurrencyLabel, toOptionLabel } from '@/constants/business-partner'
import { getBpStatus } from '@/lib/business-partner'
import BpStatusBadge from '@/components/sales-document/bp-status-badge'

//* format turns a raw sap value into its label, e.g. '##' to All Currencies, render draws the cell itself
type PickerColumn<T> = {
  key: string
  title: string
  format?: (value: any, row: T) => string | null
  render?: (row: T) => ReactNode
  isSortable?: boolean
}

type PickerTableProps<T> = {
  columns: PickerColumn<T>[]
  rowId: (row: T) => string
  selectedId: string | null
  onSelect: (row: T) => void
  isRowDisabled?: (row: T) => boolean
  useRows: (params: DataTableParams, hook: SafeActionHook, isEnabled: boolean) => { isLoading: boolean; data: { error: string | null } }
}

//* a live sap table with one select button per row
function PickerTable<T>({ columns, rowId, selectedId, onSelect, isRowDisabled, useRows }: PickerTableProps<T>) {
  const tableColumns: ColumnDef<T>[] = [
    ...columns.map((col): ColumnDef<T> => ({
      accessorKey: col.key,
      enableSorting: col.isSortable ?? true,
      header: ({ column }) => <DataTableColumnHeader column={column} title={col.title} />,
      cell: ({ row: { original } }) => {
        if (col.render) return col.render(original)

        const value = (original as Record<string, any>)[col.key]
        return (
          <DataTableTextCell
            value={(col.format ? col.format(value, original) : (value as string | null)) ?? ''}
            highlight={table.getState().globalFilter}
          />
        )
      }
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
            <Button
              type='button'
              size='sm'
              variant={isSelected ? 'outline' : 'default'}
              disabled={!isSelected && !!isRowDisabled?.(original)}
              onClick={() => onSelect(original)}
            >
              {isSelected ? 'Selected' : 'Select'}
            </Button>
          </DataTableActionsCellWrapper>
        )
      }
    }
  ]

  const { table, params, setData, setRowCount, refreshTable } = useDataTableServer({
    columns: tableColumns,
    initialState: {
      ...DEFAULT_TABLE_INITIAL_STATE,
      //* sort by created at only when the picker shows that column
      sorting: columns.some((col) => col.key === 'createdAt') ? DEFAULT_TABLE_INITIAL_STATE.sorting : [],
      columnPinning: { right: ['actions'] }
    },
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

//* sales quotations and sales orders, customers and sap leads
export function SalesBpPickerModal({ isOpen, selectedCode, onSelect, onClose, day }: PickerModalProps<SalesBpPickerRow> & { day: string }) {
  return (
    <Modal
      isOpen={isOpen}
      title={
        <>
          Select Business Partner <SapLiveBadge />
        </>
      }
      description={`Customers and leads in SAP, with their status on ${day}. An inactive one cannot be picked.`}
      size='full'
      onClose={onClose}
      extendedProps={{ dialogTitleProps: { className: 'flex items-center gap-2' } }}
    >
      {isOpen && (
        <PickerTable<SalesBpPickerRow>
          columns={[
            { key: 'CardCode', title: 'Code' },
            { key: 'CardName', title: 'Name' },
            { key: 'CardType', title: 'BP Type', format: (value) => toOptionLabel(CARD_TYPE_OPTIONS, value) },
            { key: 'Currency', title: 'Currency', format: toCurrencyLabel },
            { key: 'Status', title: 'Status', isSortable: false, render: (row) => <BpStatusBadge status={getBpStatus(row, day)} /> }
          ]}
          rowId={(row) => row.CardCode}
          selectedId={selectedCode}
          onSelect={onSelect}
          isRowDisabled={(row) => !getBpStatus(row, day).isActive}
          useRows={useDataTableSalesBpsSvr}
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

export function LeadPickerModal({ isOpen, selectedCode, onSelect, onClose }: PickerModalProps<LeadWithInclude>) {
  return (
    <Modal
      isOpen={isOpen}
      title='Select Lead'
      description='Leads in the current company. Converted leads are picked as their customer.'
      size='full'
      onClose={onClose}
    >
      {isOpen && (
        <PickerTable<LeadWithInclude>
          columns={[
            { key: 'name', title: 'Name' },
            { key: 'contactName', title: 'Contact' },
            { key: 'email', title: 'Email' },
            { key: 'mobilePhone', title: 'Mobile' },
            {
              key: 'stageName',
              title: 'Stage',
              render: (row) => <Badge variant={toBadgeVariant(row.stage.color)}>{row.stage.name}</Badge>
            },
            {
              key: 'priorityName',
              title: 'Priority',
              render: (row) => (row.priority ? <Badge variant={toBadgeVariant(row.priority.color)}>{row.priority.name}</Badge> : null)
            },
            { key: 'industryName', title: 'Industry', format: (_, row) => row.industry?.name ?? null },
            { key: 'cardCode', title: 'SAP Code' }
          ]}
          rowId={(row) => String(row.code)}
          selectedId={selectedCode}
          onSelect={onSelect}
          useRows={useDataTableLeadPickerSvr}
        />
      )}
    </Modal>
  )
}

export function OpportunityPickerModal({ isOpen, selectedCode, onSelect, onClose }: PickerModalProps<OpportunityRow>) {
  return (
    <Modal isOpen={isOpen} title='Select Opportunity' description='Opportunities in the current company.' size='full' onClose={onClose}>
      {isOpen && (
        <PickerTable<OpportunityRow>
          columns={[
            { key: 'code', title: 'ID', format: String },
            { key: 'title', title: 'Title' },
            { key: 'linkedTo', title: 'Linked To', isSortable: false, format: (_, row) => toOpportunityLinkLabel(row) },
            {
              key: 'products',
              title: 'Products & Services',
              isSortable: false,
              render: (row) =>
                row.products.length > 0 ? (
                  <div className='flex flex-wrap gap-1'>
                    {row.products.map(({ product }) => (
                      <Badge key={product.code} variant='outline'>
                        {product.name}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  NO_PRODUCTS_LABEL
                )
            },
            { key: 'status', title: 'Status', render: (row) => <OpportunityStatusBadge status={row.stage.status} /> },
            { key: 'value', title: 'Value', format: (value, row) => toOpportunityValueLabel(value, row.currency) }
          ]}
          rowId={(row) => String(row.code)}
          selectedId={selectedCode}
          onSelect={onSelect}
          useRows={useDataTableOpportunityPickerSvr}
        />
      )}
    </Modal>
  )
}
