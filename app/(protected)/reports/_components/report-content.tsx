'use client'

import { useRouter } from 'nextjs-toploader/app'
import { useAction } from 'next-safe-action/hooks'
import { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'

import { useDataTableReportsSvr } from '@/hooks/safe-actions/report'
import { DataTable } from '@/components/data-table/data-table'
import {
  DataTableActionsCellWrapper,
  DataTableBooleanCell,
  DataTableDateCell,
  DataTableNumberCell,
  DataTableTextCell
} from '@/components/data-table/data-table-column-cell'
import { DataTableColumnHeader } from '@/components/data-table/data-table-column-header'
import DataTableContainer from '@/components/data-table/data-table-container'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import DataTableToolbar from '@/components/data-table/data-table-toolbar'
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options'
import DataTableColumnFilter from '@/components/data-table/data-table-faceted-filter'
import { DataTableActionsOptions } from '@/components/data-table/data-table-options'
import { DataTablePagination } from '@/components/data-table/data-table-pagination'
import DataTableColumnDateFilter from '@/components/data-table/data-table-column-date-filter'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableShowDeletedToggle from '@/components/data-table/data-table-show-deleted-toggle'
import DataTableRefreshButton from '@/components/data-table/data-table-refresh-button'
import DataTableExportButton from '@/components/data-table/data-table-export-button'
import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import Header from '@/components/header'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import ContentWrapper from '@/components/content-wrapper'
import AlertModal from '@/components/alert-modal'
import CanView from '@/components/rbac/can-view'
import { useConfirmAction } from '@/hooks/use-confirm-action'
import { useDataTableServer } from '@/hooks/use-data-table-server'
import { dateFilterFn, getSoftDeletedRowClassName, multiSelectFilterFn } from '@/lib/data-table'
import { formatDate } from '@/lib/utils'
import { exportToExcel } from '@/lib/xlsx'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import {
  getAddReportUrl,
  REPORT_MODULE_OPTIONS,
  REPORT_MODULES,
  REPORT_TYPE_LABELS,
  REPORT_TYPE_OPTIONS,
  ReportModuleKey
} from '@/constants/report'
import { deleteReport, getDataTableReportsSvrClient, markReportAsDefault, ReportListItem, restoreReport } from '@/actions/report'

const YES_NO_OPTIONS = [
  { label: 'Yes', value: 'Yes' },
  { label: 'No', value: 'No' }
]

export default function ReportContent() {
  const router = useRouter()

  const DATA_TABLE_UNIQUE_KEY = 'reports'

  const deleteConfirm = useConfirmAction<{ code: number; title: string }>()
  const restoreConfirm = useConfirmAction<{ code: number; title: string }>()

  const getModuleLabel = (moduleKey: string) => REPORT_MODULES[moduleKey as ReportModuleKey]?.label ?? moduleKey

  const columns: ColumnDef<ReportListItem>[] = [
    {
      accessorKey: 'code',
      header: ({ column }) => <DataTableColumnHeader column={column} title='ID' />,
      cell: ({ row: { original } }) => <DataTableNumberCell value={original.code} highlight={table.getState().globalFilter} />,
      meta: { title: 'ID', exportValue: (row) => row.code }
    },
    {
      accessorKey: 'title',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Title' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.title} highlight={table.getState().globalFilter} />,
      meta: { title: 'Title', exportValue: (row) => row.title }
    },
    {
      accessorKey: 'fileName',
      header: ({ column }) => <DataTableColumnHeader column={column} title='File Name' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.fileName} highlight={table.getState().globalFilter} />,
      meta: { title: 'File Name', exportValue: (row) => row.fileName }
    },
    {
      accessorKey: 'moduleKey',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Module' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={getModuleLabel(original.moduleKey)} />,
      meta: { title: 'Module', options: REPORT_MODULE_OPTIONS, exportValue: (row) => getModuleLabel(row.moduleKey) }
    },
    {
      accessorKey: 'type',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Type' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={REPORT_TYPE_LABELS[original.type]} />,
      meta: { title: 'Type', options: REPORT_TYPE_OPTIONS, exportValue: (row) => REPORT_TYPE_LABELS[row.type] }
    },
    {
      accessorFn: (row) => (row.isDefault ? 'Yes' : 'No'),
      accessorKey: 'isDefault',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Default' />,
      cell: ({ row: { original } }) => (original.isDefault ? <Badge variant='default'>Default</Badge> : null),
      meta: { title: 'Default', options: YES_NO_OPTIONS, exportValue: (row) => (row.isDefault ? 'Yes' : 'No') }
    },
    {
      accessorFn: (row) => (row.isActive ? 'Yes' : 'No'),
      accessorKey: 'isActive',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Active' />,
      cell: ({ row: { original } }) => (
        <DataTableBooleanCell value={original.isActive} display={{ type: 'text', true: 'Yes', false: 'No' }} />
      ),
      meta: { title: 'Active', options: YES_NO_OPTIONS, exportValue: (row) => (row.isActive ? 'Yes' : 'No') }
    },
    {
      accessorKey: 'createdAt',
      filterFn: dateFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Created At' />,
      cell: ({ row: { original } }) => <DataTableDateCell value={original.createdAt} />,
      meta: { title: 'Created At', exportValue: (row) => formatDate(new Date(row.createdAt), 'yyyy-MM-dd HH:mm:ss') }
    },
    {
      accessorKey: 'updatedAt',
      filterFn: dateFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Updated At' />,
      cell: ({ row: { original } }) => <DataTableDateCell value={original.updatedAt} />,
      meta: { title: 'Updated At', exportValue: (row) => formatDate(new Date(row.updatedAt), 'yyyy-MM-dd HH:mm:ss') }
    },
    {
      accessorKey: 'actions',
      enableSorting: false,
      enableHiding: false,
      minSize: 170,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Actions' className='text-center' />,
      cell: ({ row: { original } }) => {
        const { code, title, deletedAt, isDefault, isActive } = original

        return (
          <DataTableActionsCellWrapper>
            {!deletedAt ? (
              <>
                <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                  <TooltipWrapper label='View'>
                    <Button variant='ghost' size='icon-sm' onClick={() => router.push(`/reports/${code}/view`)}>
                      <Icons.eye className='text-muted-foreground size-4' />
                    </Button>
                  </TooltipWrapper>
                </CanView>

                <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                  <TooltipWrapper label='Edit'>
                    <Button variant='ghost' size='icon-sm' onClick={() => router.push(`/reports/${code}`)}>
                      <Icons.pencil className='text-muted-foreground size-4' />
                    </Button>
                  </TooltipWrapper>
                </CanView>

                <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                  <TooltipWrapper label={isDefault ? 'Default' : isActive ? 'Set as Default' : 'Inactive reports cannot be default'}>
                    {/* //* span keeps the tooltip working on a disabled button */}
                    <span>
                      <Button variant='ghost' size='icon-sm' disabled={isDefault || !isActive} onClick={() => handleMarkAsDefault(code)}>
                        {isDefault ? (
                          <Icons.bookMark className='size-4 text-amber-500' />
                        ) : (
                          <Icons.bookmarkX className='text-muted-foreground size-4' />
                        )}
                      </Button>
                    </span>
                  </TooltipWrapper>
                </CanView>

                <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.DELETE}>
                  <TooltipWrapper label='Delete'>
                    <Button variant='ghost' size='icon-sm' onClick={() => deleteConfirm.open({ code, title })}>
                      <Icons.trash className='text-destructive size-4' />
                    </Button>
                  </TooltipWrapper>
                </CanView>
              </>
            ) : (
              <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
                <TooltipWrapper label='Restore'>
                  <Button variant='ghost' size='icon-sm' onClick={() => restoreConfirm.open({ code, title })}>
                    <Icons.restore className='text-primary size-5' />
                  </Button>
                </TooltipWrapper>
              </CanView>
            )}
          </DataTableActionsCellWrapper>
        )
      }
    }
  ]

  const { table, params, setData, setRowCount, isShowDeleted, setIsShowDeleted, refreshKey, refetch, refreshTable } = useDataTableServer({
    columns,
    initialState: { ...DEFAULT_TABLE_INITIAL_STATE, columnVisibility: { createdAt: false, updatedAt: false } },
    getRowId: (row) => row.id
  })

  const dataTableReportsSvr = useDataTableReportsSvr(params, { setData, setRowCount }, [refreshKey])
  const dataTableReportsSvrExport = useAction(getDataTableReportsSvrClient)
  const deleteReportAction = useAction(deleteReport)
  const restoreReportAction = useAction(restoreReport)
  const markReportAsDefaultAction = useAction(markReportAsDefault)

  //* runs a row mutation behind a toast, then reloads the table
  const runRowAction = (promise: Promise<any>, loading: string) => {
    toast.promise(promise, {
      loading,
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Something went wrong! Please try again later.', expectedError: true }
        if (result.error) throw { message: result.message, expectedError: true }

        refetch()
        return result.message
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  const handleMarkAsDefault = (code: number) => runRowAction(markReportAsDefaultAction.executeAsync({ code }), 'Setting default report...')

  const handleConfirmDelete = () => {
    if (!deleteConfirm.target?.code) return
    const { code } = deleteConfirm.target
    deleteConfirm.close()
    runRowAction(deleteReportAction.executeAsync({ code }), 'Deleting report...')
  }

  const handleConfirmRestore = () => {
    if (!restoreConfirm.target?.code) return
    const { code } = restoreConfirm.target
    restoreConfirm.close()
    runRowAction(restoreReportAction.executeAsync({ code }), 'Restoring report...')
  }

  const handleExport = async () => {
    const visibleColumns = table.getVisibleLeafColumns().filter((column) => column.id !== 'actions' && column.columnDef.meta?.exportValue)

    if (visibleColumns.length === 0) {
      toast.error('No columns available to export!')
      return
    }

    const headers = visibleColumns.map((column) => column.columnDef.meta?.title ?? column.id)

    toast.promise(dataTableReportsSvrExport.executeAsync({ ...params, isExport: true }), {
      loading: 'Preparing export...',
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to export reports!', expectedError: true }

        const rows = result.data.map((row) => visibleColumns.map((column) => column.columnDef.meta!.exportValue!(row)))

        exportToExcel({
          fileName: `${DATA_TABLE_UNIQUE_KEY.toUpperCase()}-${formatDate(new Date(), 'yyyy-MM-dd-HHmmss')}.xlsx`,
          sheetName: 'EXPORTED_DATA',
          headers,
          rows
        })

        return 'Reports exported successfully!'
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Reports' description='Design the reports and pick the one each page opens'>
        <div className='flex w-full flex-wrap items-center justify-center gap-2 lg:ml-auto lg:w-auto lg:justify-end'>
          <div className='order-last flex w-full justify-center lg:hidden'>
            <DataTablePagination table={table} isServerSide isCompact />
          </div>

          <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
            <DropdownMenu>
              <TooltipWrapper label='Add Report'>
                <DropdownMenuTrigger asChild>
                  <Button type='button'>
                    <Icons.plus /> Add Report <Icons.down />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipWrapper>

              <DropdownMenuContent className='w-auto min-w-20' align='end'>
                <DropdownMenuItem onClick={() => router.push(getAddReportUrl('DASHBOARD'))}>
                  <Icons.dashboard /> Add Dashboard
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push(getAddReportUrl('PAGINATED'))}>
                  <Icons.fileText /> Add Paginated
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </CanView>

          <div className='flex shrink-0 items-center gap-2'>
            <DataTableRefreshButton onRefresh={refreshTable} isLoading={dataTableReportsSvr.isLoading} />

            {/* //* only a user who can restore sees deleted rows, the server checks it too */}
            <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
              <DataTableShowDeletedToggle
                isShowDeleted={isShowDeleted}
                onToggle={setIsShowDeleted}
                isLoading={dataTableReportsSvr.isLoading}
              />
            </CanView>

            <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.EXPORT}>
              <DataTableExportButton onExport={handleExport} isLoading={dataTableReportsSvrExport.isExecuting} />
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
              <DataTableGlobalSearch table={table} isLoading={dataTableReportsSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('moduleKey')} title='Module' isLoading={dataTableReportsSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('type')} title='Type' isLoading={dataTableReportsSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('isDefault')} title='Default' isLoading={dataTableReportsSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('isActive')} title='Active' isLoading={dataTableReportsSvr.isLoading} />
              <DataTableColumnDateFilter
                column={table.getColumn('createdAt')}
                title='Created At'
                isLoading={dataTableReportsSvr.isLoading}
              />
              <DataTableColumnDateFilter
                column={table.getColumn('updatedAt')}
                title='Updated At'
                isLoading={dataTableReportsSvr.isLoading}
              />
            </DataTableColumnFilterWrapper>
          </DataTableToolbar>

          <DataTable
            table={table}
            isLoading={dataTableReportsSvr.isLoading}
            isServerSide
            getRowClassName={getSoftDeletedRowClassName}
            paginationClassName='max-lg:hidden'
          />
        </DataTableContainer>
      </ContentWrapper>

      <AlertModal
        isOpen={deleteConfirm.isOpen}
        title='Are you sure?'
        description={`Are you sure you want to delete the report "${deleteConfirm.target?.title}"?`}
        onConfirm={handleConfirmDelete}
        onConfirmText='Delete'
        onCancel={deleteConfirm.close}
      />

      <AlertModal
        isOpen={restoreConfirm.isOpen}
        title='Are you sure?'
        description={`Are you sure you want to restore the report "${restoreConfirm.target?.title}"?`}
        onConfirm={handleConfirmRestore}
        onConfirmText='Restore'
        onCancel={restoreConfirm.close}
      />
    </div>
  )
}
