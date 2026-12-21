'use client'

import { useEffect, useMemo } from 'react'
import { useRouter } from 'nextjs-toploader/app'
import { useAction } from 'next-safe-action/hooks'
import { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'

import { SalesQuotationRow, getDataTableSalesQuotationsSvrClient } from '@/actions/sales-quotation'
import { useDataTableSalesQuotationsSvr, useSalesQuotationLookups } from '@/hooks/safe-actions/sales-quotation'
import { DataTable } from '@/components/data-table/data-table'
import { DataTableActionsCellWrapper, DataTableDateCell, DataTableTextCell } from '@/components/data-table/data-table-column-cell'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import DataTableContainer from '@/components/data-table/data-table-container'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import DataTableToolbar from '@/components/data-table/data-table-toolbar'
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options'
import { DataTableActionsOptions } from '@/components/data-table/data-table-options'
import { DataTablePagination } from '@/components/data-table/data-table-pagination'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableRefreshButton from '@/components/data-table/data-table-refresh-button'
import DataTableExportButton from '@/components/data-table/data-table-export-button'
import DataTableColumnFilter from '@/components/data-table/data-table-faceted-filter'
import { FilterOption } from '@/types/data-table'
import { useDataTableServer } from '@/hooks/use-data-table-server'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import Header from '@/components/header'
import SapLiveBadge from '@/components/sap-live-badge'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import ContentWrapper from '@/components/content-wrapper'
import CanView from '@/components/rbac/can-view'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { isDocumentOpen, toDocumentStatus } from '@/constants/sales-document'
import { formatAmount, getDocTotal } from '@/lib/sales-document'
import { formatDate } from '@/lib/utils'
import { exportToExcel } from '@/lib/xlsx'
import DocumentStatusBadge from '@/components/sales-document/document-status-badge'

const STATUS_FILTER_OPTIONS: FilterOption[] = [
  { label: 'Open', value: 'bost_Open' },
  { label: 'Closed', value: 'bost_Close' }
]

export default function SalesQuotationContent() {
  const router = useRouter()

  const DATA_TABLE_UNIQUE_KEY = 'sales-quotations'

  const lookups = useSalesQuotationLookups()

  const salesPersonOptions = useMemo(
    () => lookups.data.salesPersons.map((s): FilterOption => ({ label: s.SalesEmployeeName, value: String(s.SalesEmployeeCode) })),
    [lookups.data]
  )

  const columns: ColumnDef<SalesQuotationRow>[] = [
    {
      accessorKey: 'DocNum',
      header: ({ column }) => <DataTableColumnHeader column={column} title='No.' />,
      cell: ({ row: { original: data } }) => <DataTableTextCell value={data.DocNo} highlight={table.getState().globalFilter} />,
      meta: { title: 'No.', exportValue: (row) => row.DocNo }
    },
    {
      accessorKey: 'CardCode',
      header: ({ column }) => <DataTableColumnHeader column={column} title='BP Code' />,
      cell: ({ row: { original: data } }) => <DataTableTextCell value={data.CardCode} highlight={table.getState().globalFilter} />,
      meta: { title: 'BP Code', exportValue: (row) => row.CardCode }
    },
    {
      accessorKey: 'CardName',
      header: ({ column }) => <DataTableColumnHeader column={column} title='BP Name' />,
      cell: ({ row: { original: data } }) => <DataTableTextCell value={data.CardName} highlight={table.getState().globalFilter} />,
      meta: { title: 'BP Name', exportValue: (row) => row.CardName }
    },
    {
      accessorKey: 'DocDate',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Posting Date' />,
      cell: ({ row: { original: data } }) => <DataTableDateCell value={data.DocDate} formatStr='MMM d, yyyy' />,
      meta: { title: 'Posting Date', exportValue: (row) => formatDate(row.DocDate, 'yyyy-MM-dd') }
    },
    {
      accessorKey: 'DocDueDate',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Valid Until' />,
      cell: ({ row: { original: data } }) => <DataTableDateCell value={data.DocDueDate} formatStr='MMM d, yyyy' />,
      meta: { title: 'Valid Until', exportValue: (row) => formatDate(row.DocDueDate, 'yyyy-MM-dd') }
    },
    {
      id: 'Status',
      accessorFn: (row) => toDocumentStatus(row),
      enableSorting: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Status' />,
      cell: ({ row: { original: data } }) => <DocumentStatusBadge status={toDocumentStatus(data)} />,
      meta: { title: 'Status', options: STATUS_FILTER_OPTIONS, exportValue: (row) => toDocumentStatus(row) }
    },
    {
      accessorKey: 'SalesEmployeeName',
      enableSorting: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Sales Employee' />,
      cell: ({ row: { original: data } }) => <DataTableTextCell value={data.SalesEmployeeName} highlight={table.getState().globalFilter} />,
      meta: { title: 'Sales Employee', options: salesPersonOptions, exportValue: (row) => row.SalesEmployeeName }
    },
    {
      accessorKey: 'DocTotal',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Total' />,
      cell: ({ row: { original: data } }) => (
        <div className='text-right tabular-nums'>{formatAmount(getDocTotal(data), data.DocCurrency || lookups.data.localCurrency)}</div>
      ),
      meta: { title: 'Total', exportValue: (row) => getDocTotal(row) }
    },
    {
      accessorKey: 'actions',
      enableSorting: false,
      enableHiding: false,
      minSize: 100,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Actions' className='text-center' />,
      cell: ({ row: { original } }) => {
        const href = `/sales-quotations/${original.DocEntry}`

        return (
          <DataTableActionsCellWrapper>
            <CanView subject={PERMISSIONS_CODES.SALES_QUOTATIONS} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
              <TooltipWrapper label='View'>
                <Button variant='ghost' size='icon-sm' onClick={() => router.push(`${href}/view`)}>
                  <Icons.eye className='text-muted-foreground size-4' />
                </Button>
              </TooltipWrapper>
            </CanView>

            {isDocumentOpen(original) && (
              <CanView subject={PERMISSIONS_CODES.SALES_QUOTATIONS} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                <TooltipWrapper label='Edit'>
                  <Button variant='ghost' size='icon-sm' onClick={() => router.push(href)}>
                    <Icons.pencil className='text-muted-foreground size-4' />
                  </Button>
                </TooltipWrapper>
              </CanView>
            )}

            {/* //* only an open quotation can be copied, as in sap */}
            {isDocumentOpen(original) && (
              <CanView subject={PERMISSIONS_CODES.SALES_ORDERS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                <TooltipWrapper label='Copy to Sales Order'>
                  <Button variant='ghost' size='icon-sm' onClick={() => router.push(`/sales-orders/add?quotation=${original.DocEntry}`)}>
                    <Icons.copy className='text-muted-foreground size-4' />
                  </Button>
                </TooltipWrapper>
              </CanView>
            )}
          </DataTableActionsCellWrapper>
        )
      }
    }
  ]

  const { table, params, setData, setRowCount, refreshKey, refreshTable } = useDataTableServer({
    columns,
    initialState: { ...DEFAULT_TABLE_INITIAL_STATE },
    getRowId: (row) => String(row.DocEntry)
  })

  //* fetched once above, every table request reuses it
  const tableLookups = useMemo(() => {
    if (!lookups.isLoaded) return undefined
    return {
      salesPersons: lookups.data.salesPersons.map(({ SalesEmployeeCode, SalesEmployeeName }) => ({ SalesEmployeeCode, SalesEmployeeName })),
      series: lookups.data.series
    }
  }, [lookups.isLoaded, lookups.data])

  const dataTableSalesQuotationsSvr = useDataTableSalesQuotationsSvr(
    { ...params, lookups: tableLookups },
    { setData, setRowCount, setPageIndex: table.setPageIndex },
    [refreshKey]
  )
  const dataTableSalesQuotationsSvrExport = useAction(getDataTableSalesQuotationsSvrClient)

  const listError = dataTableSalesQuotationsSvr.data.error

  //* sap failures come back as an error, not as an empty list
  useEffect(() => {
    if (listError) toast.error(listError)
  }, [listError])

  const handleExport = async () => {
    if (!tableLookups) return

    const visibleColumns = table.getVisibleLeafColumns().filter((column) => column.id !== 'actions' && column.columnDef.meta?.exportValue)

    if (visibleColumns.length === 0) {
      toast.error('No columns available to export!')
      return
    }

    const headers = visibleColumns.map((column) => column.columnDef.meta?.title ?? column.id)

    toast.promise(dataTableSalesQuotationsSvrExport.executeAsync({ ...params, lookups: tableLookups, isExport: true }), {
      loading: 'Preparing export...',
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to export sales quotations!', unExpectedError: true }
        if (result.error) throw { message: result.error, expectedError: true }

        const rows = result.data.map((row) => visibleColumns.map((column) => column.columnDef.meta!.exportValue!(row)))

        exportToExcel({
          fileName: `${DATA_TABLE_UNIQUE_KEY.toUpperCase()}-${formatDate(new Date(), 'yyyy-MM-dd-HHmmss')}.xlsx`,
          sheetName: 'EXPORTED_DATA',
          headers,
          rows
        })

        return 'Sales quotations exported successfully!'
      },
      error: (err: Error & { expectedError: boolean }) => {
        return err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
      }
    })
  }

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Sales Quotations' description='Manage the sales quotations in SAP' badge={<SapLiveBadge />}>
        <div className='flex w-full flex-wrap items-center justify-center gap-2 lg:ml-auto lg:w-auto lg:justify-end'>
          {/* //* the paging rides in the header on a phone, its own row once space runs out */}
          <div className='order-last flex w-full justify-center lg:hidden'>
            <DataTablePagination table={table} isServerSide isCompact />
          </div>

          <CanView subject={PERMISSIONS_CODES.SALES_QUOTATIONS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
            <TooltipWrapper label='Add Sales Quotation'>
              <Button type='button' onClick={() => router.push('/sales-quotations/add')}>
                <Icons.plus /> Add Sales Quotation
              </Button>
            </TooltipWrapper>
          </CanView>

          <div className='flex shrink-0 items-center gap-2'>
            <DataTableRefreshButton onRefresh={refreshTable} isLoading={dataTableSalesQuotationsSvr.isLoading} />

            <CanView subject={PERMISSIONS_CODES.SALES_QUOTATIONS} action={PERMISSIONS_ALLOWED_ACTIONS.EXPORT}>
              <DataTableExportButton onExport={handleExport} isLoading={dataTableSalesQuotationsSvrExport.isExecuting} />
            </CanView>

            <DataTableViewOptions table={table} isHideLabel align='end' />

            <DataTableActionsOptions table={table} isHideLabel />
          </div>
        </div>
      </Header>

      <ContentWrapper>
        <DataTableContainer>
          <DataTableToolbar>
            <DataTableColumnFilterWrapper>
              <DataTableGlobalSearch table={table} placeholder='Search...' isLoading={dataTableSalesQuotationsSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('Status')} title='Status' isLoading={dataTableSalesQuotationsSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('SalesEmployeeName')} title='Sales Employee' isLoading={lookups.isLoading} />
            </DataTableColumnFilterWrapper>
          </DataTableToolbar>

          <DataTable table={table} isLoading={dataTableSalesQuotationsSvr.isLoading} isServerSide paginationClassName='max-lg:hidden' />
        </DataTableContainer>
      </ContentWrapper>
    </div>
  )
}
