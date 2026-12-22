'use client'

import { useRouter } from 'nextjs-toploader/app'
import { ColumnDef } from '@tanstack/react-table'
import pluralize from 'pluralize'
import { useAction } from 'next-safe-action/hooks'
import { toast } from 'sonner'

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
import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import DataTableColumnFilter from '@/components/data-table/data-table-faceted-filter'
import { dateFilterFn, getSoftDeletedRowClassName, multiSelectFilterFn } from '@/lib/data-table'
import { DataTableActionsOptions } from '@/components/data-table/data-table-options'
import { DataTablePagination } from '@/components/data-table/data-table-pagination'
import { useDataTableServer } from '@/hooks/use-data-table-server'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import Header from '@/components/header'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import RefReorderButton from '../../../_components/ref-reorder-button'
import ContentWrapper from '@/components/content-wrapper'

import AlertModal from '@/components/alert-modal'
import { useConfirmAction } from '@/hooks/use-confirm-action'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import CanView from '@/components/rbac/can-view'
import { formatDate } from '@/lib/utils'
import { exportToExcel } from '@/lib/xlsx'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableShowDeletedToggle from '@/components/data-table/data-table-show-deleted-toggle'
import DataTableRefreshButton from '@/components/data-table/data-table-refresh-button'
import DataTableExportButton from '@/components/data-table/data-table-export-button'
import DataTableColumnDateFilter from '@/components/data-table/data-table-column-date-filter'
import { RefOpportunityStage } from '@/prisma/generated/client'
import { OPPORTUNITY_STATUS_OPTIONS } from '@/lib/opportunity'
import { REF_ROUTE_PREFIX, REF_UNCOMMON_MAPPING } from '@/constants/references'
import {
  deleteRefOpportunityStage,
  getDataTableRefOpportunityStagesSvrClient,
  restoreRefOpportunityStage,
  toggleDefaultRefOpportunityStage
} from '@/actions/reference-opportunity-stage'
import { useDataTableRefOpportunityStageSvr } from '@/hooks/safe-actions/reference-opportunity-stage'
import { Badge } from '@/components/ui/badge'
import { BADGE_COLOR_FILTER_OPTIONS, toBadgeVariant } from '@/lib/color'

export default function RefOpportunityStageContent() {
  const router = useRouter()

  const REF_OBJ = REF_UNCOMMON_MAPPING.RefOpportunityStage
  const { title, description } = REF_OBJ

  const DATA_TABLE_UNIQUE_KEY = 'REF_OPPORTUNITY_STAGE'
  const LOWER_CASE_TITLE = title.toLowerCase()
  const SINGULAR_LOWER_CASE_TITLE = pluralize.singular(LOWER_CASE_TITLE)
  const SINGULAR_TITLE = pluralize.singular(title)

  const deleteConfirm = useConfirmAction<{ code: string; name: string }>()
  const restoreConfirm = useConfirmAction<{ code: string; name: string }>()
  const toggleDefaultConfirm = useConfirmAction<{ code: string; name: string; isDefault: boolean }>()

  const columns: ColumnDef<RefOpportunityStage>[] = [
    {
      accessorKey: 'code',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Code' />,
      cell: ({ row: { original: data } }) => <DataTableTextCell value={data.code} highlight={table.getState().globalFilter} />,
      meta: { title: 'Code', exportValue: (row) => row.code }
    },
    {
      accessorKey: 'name',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Name' />,
      cell: ({ row: { original: data } }) => <DataTableTextCell value={data.name} highlight={table.getState().globalFilter} />,
      meta: { title: 'Name', exportValue: (row) => row.name }
    },
    {
      accessorKey: 'description',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Description' />,
      cell: ({ row: { original: data } }) => <DataTableTextCell value={data.description} highlight={table.getState().globalFilter} />,
      meta: { title: 'Description', exportValue: (row) => row.description }
    },
    {
      accessorKey: 'probability',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Probability' />,
      cell: ({ row: { original: data } }) => `${data.probability}%`,
      meta: { title: 'Probability', exportValue: (row) => row.probability }
    },
    {
      accessorKey: 'status',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Status' />,
      cell: ({ row: { original: data } }) => (
        <DataTableTextCell
          value={OPPORTUNITY_STATUS_OPTIONS.find((option) => option.value === data.status)?.label ?? data.status}
          highlight={table.getState().globalFilter}
        />
      ),
      meta: { title: 'Status', options: OPPORTUNITY_STATUS_OPTIONS, exportValue: (row) => row.status }
    },
    {
      accessorKey: 'color',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Color' />,
      cell: ({ row: { original: data } }) => {
        if (!data.color) return '—'

        return (
          <Badge variant={toBadgeVariant(data.color)}>
            {/* //* the stored value, not a label, so search matches it exactly as typed */}
            <DataTableTextCell value={data.color} highlight={table.getState().globalFilter} />
          </Badge>
        )
      },
      meta: { title: 'Color', options: BADGE_COLOR_FILTER_OPTIONS, exportValue: (row) => row.color }
    },
    {
      accessorKey: 'sortOrder',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Order' />,
      cell: ({ row: { original: data } }) => <DataTableNumberCell value={data.sortOrder} highlight={table.getState().globalFilter} />,
      meta: { title: 'Order', exportValue: (row) => row.sortOrder }
    },
    {
      accessorFn: (row) => (row?.isActive ? 'Yes' : 'No'),
      accessorKey: 'isActive',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Active' />,
      cell: ({ row: { original: data } }) => (
        <DataTableBooleanCell
          value={data.isActive}
          display={{ type: 'text', true: 'Yes', false: 'No' }}
          highlight={table.getState().globalFilter}
        />
      ),
      meta: {
        title: 'Active',
        options: [
          { label: 'Yes', value: 'Yes' },
          { label: 'No', value: 'No' }
        ],
        exportValue: (row) => (row.isActive ? 'Yes' : 'No')
      }
    },
    {
      accessorFn: (row) => (row?.isDefault ? 'Yes' : 'No'),
      accessorKey: 'isDefault',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Default' />,
      cell: ({ row: { original: data } }) => (
        <DataTableBooleanCell
          value={data.isDefault}
          display={{ type: 'text', true: 'Yes', false: 'No' }}
          highlight={table.getState().globalFilter}
        />
      ),
      meta: {
        title: 'Default',
        options: [
          { label: 'Yes', value: 'Yes' },
          { label: 'No', value: 'No' }
        ],
        exportValue: (row) => (row.isDefault ? 'Yes' : 'No')
      }
    },
    {
      accessorKey: 'createdAt',
      filterFn: dateFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Created At' />,
      cell: ({ row: { original: data } }) => <DataTableDateCell value={data.createdAt} />,
      meta: { title: 'Created At', exportValue: (row) => formatDate(new Date(row.createdAt), 'yyyy-MM-dd HH:mm:ss') }
    },
    {
      accessorKey: 'updatedAt',
      filterFn: dateFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Updated At' />,
      cell: ({ row: { original: data } }) => <DataTableDateCell value={data.updatedAt} />,
      meta: { title: 'Updated At', exportValue: (row) => formatDate(new Date(row.updatedAt), 'yyyy-MM-dd HH:mm:ss') }
    },
    {
      accessorKey: 'actions',
      enableSorting: false,
      enableHiding: false,
      minSize: 140,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Actions' className='text-center' />,
      cell: ({ row: { original } }) => {
        const { code, name, deletedAt, isSystem, isDefault } = original

        const isSoftDeleted = deletedAt

        return (
          <>
            <DataTableActionsCellWrapper>
              {!isSoftDeleted ? (
                <>
                  <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                    <TooltipWrapper label='View'>
                      <Button variant='ghost' size='icon-sm' onClick={() => router.push(`${REF_OBJ.url}/${code}/view`)}>
                        <Icons.eye className='text-muted-foreground size-4' />
                      </Button>
                    </TooltipWrapper>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                    <TooltipWrapper label='Edit'>
                      <Button variant='ghost' size='icon-sm' onClick={() => router.push(`${REF_OBJ.url}/${code}`)}>
                        <Icons.pencil className='text-muted-foreground size-4' />
                      </Button>
                    </TooltipWrapper>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                    <TooltipWrapper label={isDefault ? 'Remove as Default' : 'Set as Default'}>
                      <Button variant='ghost' size='icon-sm' onClick={() => toggleDefaultConfirm.open({ code, name, isDefault })}>
                        {isDefault ? (
                          <Icons.bookMark className='size-4 text-amber-500' />
                        ) : (
                          <Icons.bookmarkX className='text-muted-foreground size-4' />
                        )}
                      </Button>
                    </TooltipWrapper>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.DELETE}>
                    <TooltipWrapper label='Delete'>
                      <Button variant='ghost' size='icon-sm' onClick={() => deleteConfirm.open({ code, name })} hidden={isSystem}>
                        <Icons.trash className='text-destructive size-4' />
                      </Button>
                    </TooltipWrapper>
                  </CanView>
                </>
              ) : (
                <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
                  <TooltipWrapper label='Restore'>
                    <Button variant='ghost' size='icon-sm' onClick={() => restoreConfirm.open({ code, name })}>
                      <Icons.restore className='text-primary size-5' />
                    </Button>
                  </TooltipWrapper>
                </CanView>
              )}
            </DataTableActionsCellWrapper>
          </>
        )
      }
    }
  ]

  const { table, params, setData, setRowCount, isShowDeleted, setIsShowDeleted, refreshKey, refetch, refreshTable } = useDataTableServer({
    columns,
    initialState: {
      ...DEFAULT_TABLE_INITIAL_STATE,
      sorting: [{ id: 'sortOrder', desc: false }],
      columnVisibility: { createdAt: false, updatedAt: false }
    },
    getRowId: (row) => row.id
  })

  const dataTableRefCommonSvr = useDataTableRefOpportunityStageSvr(params, { setData, setRowCount }, [refreshKey])
  const dataTableRefCommonsSvrExport = useAction(getDataTableRefOpportunityStagesSvrClient)
  const deleteRefCommonAction = useAction(deleteRefOpportunityStage)
  const restoreRefCommonAction = useAction(restoreRefOpportunityStage)
  const toggleDefaultRefCommonAction = useAction(toggleDefaultRefOpportunityStage)

  const handleExport = async () => {
    const visibleColumns = table.getVisibleLeafColumns().filter((column) => column.id !== 'actions' && column.columnDef.meta?.exportValue)

    if (visibleColumns.length === 0) {
      toast.error('No columns available to export!')
      return
    }

    const headers = visibleColumns.map((column) => column.columnDef.meta?.title ?? column.id)

    toast.promise(dataTableRefCommonsSvrExport.executeAsync({ ...params, isExport: true }), {
      loading: 'Preparing export...',
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: `Failed to export ${LOWER_CASE_TITLE}!`, unExpectedError: true }

        const rows = result.data.map((row) => visibleColumns.map((column) => column.columnDef.meta!.exportValue!(row)))

        exportToExcel({
          fileName: `${DATA_TABLE_UNIQUE_KEY.toUpperCase()}-${formatDate(new Date(), 'yyyy-MM-dd-HHmmss')}.xlsx`,
          sheetName: 'EXPORTED_DATA',
          headers,
          rows
        })

        return `${title} exported successfully!`
      },
      error: (err: Error & { expectedError: boolean }) => {
        return err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
      }
    })
  }

  const handleConfirmDeleteRefCommon = async () => {
    if (!deleteConfirm.target || !deleteConfirm?.target?.code) return

    const { code } = deleteConfirm?.target

    deleteConfirm.close()

    toast.promise(deleteRefCommonAction.executeAsync({ code }), {
      loading: `Deleting ${SINGULAR_LOWER_CASE_TITLE}...`,
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: `Failed to delete ${SINGULAR_LOWER_CASE_TITLE}!`, unExpectedError: true }

        if (!result.error) {
          refetch()

          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) => {
        return err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
      }
    })
  }

  const handleConfirmRestoreRefCommon = async () => {
    if (!restoreConfirm.target || !restoreConfirm?.target?.code) return

    const { code } = restoreConfirm?.target

    restoreConfirm.close()

    toast.promise(restoreRefCommonAction.executeAsync({ code }), {
      loading: `Restoring ${SINGULAR_LOWER_CASE_TITLE}...`,
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: `Failed to restore ${SINGULAR_LOWER_CASE_TITLE}!`, unExpectedError: true }

        if (!result.error) {
          refetch()

          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) => {
        return err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
      }
    })
  }

  const handleConfirmToggleDefaultRefCommon = async () => {
    if (!toggleDefaultConfirm.target || !toggleDefaultConfirm?.target?.code) return

    const { code, isDefault } = toggleDefaultConfirm?.target

    toggleDefaultConfirm.close()

    //* the target carries the current value, so the action receives the flipped one
    toast.promise(toggleDefaultRefCommonAction.executeAsync({ code, isDefault: !isDefault }), {
      loading: `${isDefault ? 'Removing' : 'Setting'} default ${SINGULAR_LOWER_CASE_TITLE}...`,
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: `Failed to update default ${SINGULAR_LOWER_CASE_TITLE}!`, unExpectedError: true }

        if (!result.error) {
          refetch()

          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) => {
        return err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
      }
    })
  }

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title={title} description={description}>
        <div className='flex w-full flex-wrap items-center justify-center gap-2 lg:ml-auto lg:w-auto lg:justify-end'>
          {/* //* the paging rides in the header on a phone, its own row once space runs out */}
          <div className='order-last flex w-full justify-center lg:hidden'>
            <DataTablePagination table={table} isServerSide isCompact />
          </div>

          <TooltipWrapper label='Back'>
            <Button type='button' variant='outline' onClick={() => router.push(REF_ROUTE_PREFIX)}>
              <Icons.arrowLeft /> Back
            </Button>
          </TooltipWrapper>

          <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
            <TooltipWrapper label={`Add ${SINGULAR_LOWER_CASE_TITLE}`}>
              <Button type='button' onClick={() => router.push(`${REF_OBJ.url}/add`)}>
                <Icons.plus /> Add {SINGULAR_TITLE}
              </Button>
            </TooltipWrapper>
          </CanView>

          <RefReorderButton refKey='RefOpportunityStage' title={title} onSuccess={refetch} />

          <div className='flex max-w-full flex-wrap items-center justify-center gap-2'>
            <DataTableRefreshButton onRefresh={refreshTable} isLoading={dataTableRefCommonSvr.isLoading} />

            {/* //* only a user who can restore sees deleted rows, the server checks it too */}
            <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
              <DataTableShowDeletedToggle
                isShowDeleted={isShowDeleted}
                onToggle={setIsShowDeleted}
                isLoading={dataTableRefCommonSvr.isLoading}
              />
            </CanView>

            <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.EXPORT}>
              <DataTableExportButton onExport={handleExport} isLoading={dataTableRefCommonsSvrExport.isExecuting} />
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
              <DataTableGlobalSearch table={table} isLoading={dataTableRefCommonSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('status')} title='Status' isLoading={dataTableRefCommonSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('color')} title='Color' isLoading={dataTableRefCommonSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('isActive')} title='Active' isLoading={dataTableRefCommonSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('isDefault')} title='Default' isLoading={dataTableRefCommonSvr.isLoading} />
              <DataTableColumnDateFilter
                column={table.getColumn('createdAt')}
                title='Created At'
                isLoading={dataTableRefCommonSvr.isLoading}
              />
              <DataTableColumnDateFilter
                column={table.getColumn('updatedAt')}
                title='Updated At'
                isLoading={dataTableRefCommonSvr.isLoading}
              />
            </DataTableColumnFilterWrapper>
          </DataTableToolbar>

          <DataTable
            table={table}
            isLoading={dataTableRefCommonSvr.isLoading}
            isServerSide
            getRowClassName={getSoftDeletedRowClassName}
            paginationClassName='max-lg:hidden'
          />
        </DataTableContainer>
      </ContentWrapper>

      <AlertModal
        isOpen={deleteConfirm.isOpen}
        title='Are you sure?'
        description={`Are you sure you want to delete this ${SINGULAR_LOWER_CASE_TITLE}${deleteConfirm?.target?.name ? ` named "${deleteConfirm.target.name}"` : ''}?`}
        onConfirm={handleConfirmDeleteRefCommon}
        onConfirmText='Delete'
        onCancel={deleteConfirm.close}
      />

      <AlertModal
        isOpen={toggleDefaultConfirm.isOpen}
        title='Are you sure?'
        description={
          toggleDefaultConfirm?.target?.isDefault
            ? `Are you sure you want to remove "${toggleDefaultConfirm?.target?.name}" as the default ${SINGULAR_LOWER_CASE_TITLE}?`
            : `Are you sure you want to set "${toggleDefaultConfirm?.target?.name}" as the default ${SINGULAR_LOWER_CASE_TITLE}? The current default will be replaced.`
        }
        onConfirm={handleConfirmToggleDefaultRefCommon}
        onConfirmText={toggleDefaultConfirm?.target?.isDefault ? 'Remove' : 'Set as Default'}
        onCancel={toggleDefaultConfirm.close}
      />

      <AlertModal
        isOpen={restoreConfirm.isOpen}
        title='Are you sure?'
        description={`Are you sure you want to restore this ${SINGULAR_LOWER_CASE_TITLE}${restoreConfirm?.target?.name ? ` named "${restoreConfirm.target.name}"` : ''}?`}
        onConfirm={handleConfirmRestoreRefCommon}
        onConfirmText='Restore'
        onCancel={restoreConfirm.close}
      />
    </div>
  )
}
