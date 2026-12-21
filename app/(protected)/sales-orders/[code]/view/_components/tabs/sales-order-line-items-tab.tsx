'use client'

import { useMemo } from 'react'
import { Cell, ColumnDef } from '@tanstack/react-table'

import { SalesOrderLookups } from '@/actions/sales-order'
import { SapOrder } from '@/types/sap'
import { useDataTableClient } from '@/hooks/use-data-table-client'
import ContentWrapper from '@/components/content-wrapper'
import { Badge } from '@/components/ui/badge'
import { DataTable } from '@/components/data-table/data-table'
import { DataTableTextCell } from '@/components/data-table/data-table-column-cell'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import DataTableContainer from '@/components/data-table/data-table-container'
import DataTableToolbar from '@/components/data-table/data-table-toolbar'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import DataTableExportButton from '@/components/data-table/data-table-export-button'
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options'
import CanView from '@/components/rbac/can-view'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { formatAmount, fromSapDocumentRows, getDocLineTotal } from '@/lib/sales-document'
import { formatDate } from '@/lib/utils'
import { exportToExcel } from '@/lib/xlsx'
import DocumentSummary from '@/components/sales-document/document-summary'

type SalesOrderLineItemsTabProps = { order: SapOrder; lookups: SalesOrderLookups | null; baseDocNos: Record<number, string> }

//* one table row, a line or a text row, number is its place in the document
type LineItemRow = {
  id: string
  number: number
  isText: boolean
  itemCode: string
  description: string
  accountCode: string
  quantity: number | null
  unitPrice: number | null
  priceCurrency: string | null
  discountPercent: number | null
  taxCode: string
  total: number | null
  copiedFrom: string //* the quotation no. the line came from
}

export default function SalesOrderLineItemsTab({ order, lookups, baseDocNos }: SalesOrderLineItemsTabProps) {
  const DATA_TABLE_UNIQUE_KEY = 'sales-order-line-items'

  const isService = order.DocType === 'dDocument_Service'
  const currency = order.DocCurrency || lookups?.localCurrency || null

  const data = useMemo(() => {
    //* line totals come from sap in the document currency, keyed by line number
    const lineTotals = new Map(order.DocumentLines.map((line) => [line.LineNum, getDocLineTotal(line, order.DocRate)]))
    const priceCurrencies = new Map(order.DocumentLines.map((line) => [line.LineNum, line.Currency || currency]))
    const vatNames = new Map((lookups?.vatGroups ?? []).map((v) => [v.Code, `${v.Code} - ${v.Name}`]))

    return fromSapDocumentRows(order.DocumentLines, order.DocumentSpecialLines, order.DocType, order.DocRate).map(
      (row, index): LineItemRow =>
        row.kind === 'text'
          ? {
              id: row.key,
              number: index + 1,
              isText: true,
              itemCode: '',
              //* sap stores breaks as \r, which css treats as a space
              description: row.LineText.replace(/\r\n?/g, '\n'),
              accountCode: '',
              quantity: null,
              unitPrice: null,
              priceCurrency: null,
              discountPercent: null,
              taxCode: '',
              total: null,
              copiedFrom: ''
            }
          : {
              id: row.key,
              number: index + 1,
              isText: false,
              itemCode: row.ItemCode,
              description: row.ItemDescription,
              accountCode: row.AccountCode,
              quantity: row.Quantity,
              unitPrice: row.UnitPrice,
              priceCurrency: row.LineNum !== null ? (priceCurrencies.get(row.LineNum) ?? currency) : currency,
              discountPercent: row.DiscountPercent,
              taxCode: row.VatGroup ? (vatNames.get(row.VatGroup) ?? row.VatGroup) : '',
              total: row.LineNum !== null ? (lineTotals.get(row.LineNum) ?? 0) : 0,
              copiedFrom: row.BaseEntry ? (baseDocNos[row.BaseEntry] ?? '') : ''
            }
    )
  }, [order, lookups, currency, baseDocNos])

  const amount = (value: number | null) => (value === null ? '' : formatAmount(value))
  const amountCell = (value: number | null) => <div className='text-right tabular-nums'>{amount(value)}</div>

  const columns: ColumnDef<LineItemRow>[] = [
    {
      accessorKey: 'number',
      header: ({ column }) => <DataTableColumnHeader column={column} title='#' />,
      cell: ({ row: { original } }) => <span className='text-muted-foreground text-xs'>{original.number}</span>,
      meta: { title: '#', exportValue: (row) => row.number }
    },
    ...(!isService
      ? ([
          {
            accessorKey: 'itemCode',
            header: ({ column }) => <DataTableColumnHeader column={column} title='Item No.' />,
            cell: ({ row: { original } }) => <DataTableTextCell value={original.itemCode} highlight={table.getState().globalFilter} />,
            meta: { title: 'Item No.', exportValue: (row) => (row.isText ? 'TEXT' : row.itemCode) }
          }
        ] satisfies ColumnDef<LineItemRow>[])
      : []),
    {
      accessorKey: 'description',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Description' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.description} highlight={table.getState().globalFilter} />,
      meta: { title: 'Description', exportValue: (row) => row.description }
    },
    ...(isService
      ? ([
          {
            accessorKey: 'accountCode',
            header: ({ column }) => <DataTableColumnHeader column={column} title='G/L Account' />,
            cell: ({ row: { original } }) => <DataTableTextCell value={original.accountCode} highlight={table.getState().globalFilter} />,
            meta: { title: 'G/L Account', exportValue: (row) => row.accountCode }
          }
        ] satisfies ColumnDef<LineItemRow>[])
      : ([
          {
            accessorKey: 'quantity',
            header: ({ column }) => <DataTableColumnHeader column={column} title='Quantity' />,
            cell: ({ row: { original } }) => amountCell(original.quantity),
            meta: { title: 'Quantity', exportValue: (row) => row.quantity }
          },
          {
            accessorKey: 'unitPrice',
            header: ({ column }) => <DataTableColumnHeader column={column} title='Unit Price' />,
            cell: ({ row: { original } }) => (
              <div className='text-right tabular-nums'>
                {original.unitPrice === null ? '' : formatAmount(original.unitPrice, original.priceCurrency)}
              </div>
            ),
            meta: { title: 'Unit Price', exportValue: (row) => row.unitPrice }
          },
          {
            accessorKey: 'discountPercent',
            header: ({ column }) => <DataTableColumnHeader column={column} title='Discount %' />,
            cell: ({ row: { original } }) => amountCell(original.discountPercent),
            meta: { title: 'Discount %', exportValue: (row) => row.discountPercent }
          }
        ] satisfies ColumnDef<LineItemRow>[])),
    {
      accessorKey: 'taxCode',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Tax Code' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.taxCode} highlight={table.getState().globalFilter} />,
      meta: { title: 'Tax Code', exportValue: (row) => row.taxCode }
    },
    {
      accessorKey: 'total',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Total Amount' />,
      cell: ({ row: { original } }) => amountCell(original.total),
      meta: { title: 'Total Amount', exportValue: (row) => row.total }
    },
    {
      accessorKey: 'copiedFrom',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Copied From' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.copiedFrom} highlight={table.getState().globalFilter} />,
      meta: { title: 'Copied From', exportValue: (row) => row.copiedFrom }
    }
  ]

  //* a text row shows its note in whichever content column comes first, that cell then spans the rest
  const textRowColumns = columns.map((column): ColumnDef<LineItemRow> =>
    column.id === 'number' || ('accessorKey' in column && column.accessorKey === 'number')
      ? column
      : {
          ...column,
          cell: (context) =>
            context.row.original.isText ? (
              <span className='flex items-start gap-2'>
                <Badge variant='outline'>TEXT</Badge>
                <DataTableTextCell
                  value={context.row.original.description}
                  highlight={table.getState().globalFilter}
                  className='whitespace-pre-line'
                  isWrap
                />
              </span>
            ) : typeof column.cell === 'function' ? (
              column.cell(context)
            ) : null
        }
  )

  const { table } = useDataTableClient({ data, columns: textRowColumns, getRowId: (row) => row.id })

  //* the first visible content cell of a text row covers every content column, the others are left out
  const getCellSpan = (cell: Cell<LineItemRow, unknown>) => {
    if (!cell.row.original.isText || cell.column.id === 'number') return 1

    const contentCells = cell.row.getVisibleCells().filter((c) => c.column.id !== 'number')
    return contentCells[0]?.id === cell.id ? contentCells.length : 0
  }

  const handleExport = () => {
    const visibleColumns = table.getVisibleLeafColumns().filter((column) => column.columnDef.meta?.exportValue)
    const headers = visibleColumns.map((column) => column.columnDef.meta?.title ?? column.id)
    const rows = table
      .getFilteredRowModel()
      .rows.map((row) => visibleColumns.map((column) => column.columnDef.meta!.exportValue!(row.original)))

    exportToExcel({
      fileName: `${DATA_TABLE_UNIQUE_KEY.toUpperCase()}-${order.DocNum}-${formatDate(new Date(), 'yyyy-MM-dd-HHmmss')}.xlsx`,
      sheetName: 'EXPORTED_DATA',
      headers,
      rows
    })
  }

  return (
    <ContentWrapper className='h-full'>
      {/* //* min-w-0 lets the table scroll sideways instead of widening the card */}
      <div className='flex min-h-0 min-w-0 flex-1 flex-col gap-4'>
        <DataTableContainer>
          <DataTableToolbar>
            <DataTableColumnFilterWrapper>
              <DataTableGlobalSearch table={table} />
            </DataTableColumnFilterWrapper>

            <div className='ml-auto flex shrink-0 items-center gap-2'>
              <CanView subject={PERMISSIONS_CODES.SALES_ORDERS} action={PERMISSIONS_ALLOWED_ACTIONS.EXPORT}>
                <DataTableExportButton onExport={handleExport} />
              </CanView>

              <DataTableViewOptions table={table} isHideLabel align='end' />
            </div>
          </DataTableToolbar>

          <DataTable table={table} getCellSpan={getCellSpan} />
        </DataTableContainer>

        <div className='flex justify-end pb-4 pl-4'>
          <DocumentSummary document={order} currency={currency} />
        </div>
      </div>
    </ContentWrapper>
  )
}
