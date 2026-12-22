'use client'

import { useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'
import { ColumnDef } from '@tanstack/react-table'

import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import EmptyState from '@/components/empty-state'
import CanView from '@/components/rbac/can-view'
import RecordUpdateCard from '@/components/record-update-card'
import DataTableContainer from '@/components/data-table/data-table-container'
import DataTableToolbar from '@/components/data-table/data-table-toolbar'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableColumnFilter from '@/components/data-table/data-table-faceted-filter'
import DataTableColumnDateFilter from '@/components/data-table/data-table-column-date-filter'
import DataTableRefreshButton from '@/components/data-table/data-table-refresh-button'
import { DataTablePagination } from '@/components/data-table/data-table-pagination'
import { DataTableRowAction } from '@/components/data-table/data-table-row-actions'
import { useDataTableServer } from '@/hooks/use-data-table-server'
import { useDataTableLeadStageUpdateSvr, useLeadStageUpdateById } from '@/hooks/safe-actions/lead-stage-update'
import { useRefLeadStages } from '@/hooks/safe-actions/reference-lead-stage'
import { dateFilterFn, multiSelectFilterFn } from '@/lib/data-table'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { LeadWithInclude } from '@/actions/lead'
import { LeadStageUpdateWithInclude } from '@/actions/lead-stage-update'
import LeadStageUpdateForm from '../../../_components/lead-stage-update-form'

type LeadStageUpdateTimelineProps = { lead: LeadWithInclude }

export default function LeadStageUpdateTimeline({ lead }: LeadStageUpdateTimelineProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  //* the filter options live in the column meta, so the stages load before the table
  const stages = useRefLeadStages()

  const stageOptions = useMemo(() => stages.data.map((stage) => ({ label: stage.name, value: stage.name })), [stages.data])

  //* `update` drives the dialog, absent is closed, `add` is a new stage change, anything else is the entry being edited
  const updateParam = searchParams.get('update')
  const canCreate = !!CanView({
    subject: PERMISSIONS_CODES.LEAD_STAGE_UPDATES,
    action: PERMISSIONS_ALLOWED_ACTIONS.CREATE,
    isReturnBoolean: true
  })
  const canEdit = !!CanView({
    subject: PERMISSIONS_CODES.LEAD_STAGE_UPDATES,
    action: PERMISSIONS_ALLOWED_ACTIONS.EDIT,
    isReturnBoolean: true
  })

  //* a typed url only opens what the role can do
  //* a converted lead is read-only, its history can still be read
  const isConverted = !!lead.convertedAt
  const isUpdateDialogOpen = updateParam === 'add' ? canCreate && !isConverted : !!updateParam && canEdit
  const editUpdateId = updateParam && updateParam !== 'add' && canEdit ? updateParam : null

  //* the columns only carry search, filter and sort state
  const columns: ColumnDef<LeadStageUpdateWithInclude>[] = [
    {
      accessorFn: (row) => row.prevStage?.name,
      accessorKey: 'prevStageName',
      filterFn: multiSelectFilterFn,
      meta: { title: 'Previous Stage', options: stageOptions }
    },
    {
      accessorFn: (row) => row.newStage?.name,
      accessorKey: 'newStageName',
      filterFn: multiSelectFilterFn,
      meta: { title: 'New Stage', options: stageOptions }
    },
    { accessorKey: 'createdAt', filterFn: dateFilterFn, meta: { title: 'Created At' } },
    { accessorKey: 'updatedAt', filterFn: dateFilterFn, meta: { title: 'Last Activity At' } }
  ]

  const { table, params, setData, setRowCount, refreshKey, refetch, refreshTable } = useDataTableServer<LeadStageUpdateWithInclude>({
    columns,
    initialState: DEFAULT_TABLE_INITIAL_STATE,
    getRowId: (row) => row.id
  })

  const dataTableStageUpdateSvr = useDataTableLeadStageUpdateSvr(lead.code, params, { setData, setRowCount }, [refreshKey])

  //! fetched by id, the table blanks its rows while refetching, which would empty the open dialog
  const stageUpdateById = useLeadStageUpdateById(editUpdateId)

  const globalFilter = table.getState().globalFilter
  const rows = table.getRowModel().rows

  const handleOpenUpdateDialog = (update: string) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('update', update)
    router.replace(`?${params.toString()}`, { scroll: false })
  }

  const handleCloseUpdateDialog = () => {
    const params = new URLSearchParams(searchParams.toString())
    params.delete('update')
    router.replace(`?${params.toString()}`, { scroll: false })
  }

  const getRowActions = (stageUpdate: LeadStageUpdateWithInclude): DataTableRowAction[] => [
    {
      label: 'Edit',
      icon: <Icons.pencil />,
      subject: PERMISSIONS_CODES.LEAD_STAGE_UPDATES,
      action: PERMISSIONS_ALLOWED_ACTIONS.EDIT,
      onClick: () => handleOpenUpdateDialog(stageUpdate.id)
    }
  ]

  //* the refresh keeps the lead's own stage badge in step
  const handleSuccess = () => {
    refetch()
    router.refresh()
  }

  return (
    <>
      <div className='flex w-full shrink-0 flex-col'>
        <div className='flex flex-wrap items-start gap-2'>
          <ReadOnlyFieldHeader className='w-full lg:w-auto' title='Stage Updates' description='Every stage this lead has moved through' />

          <div className='flex w-full flex-wrap items-center justify-center gap-2 lg:ml-auto lg:w-auto lg:justify-end'>
            <div className='order-last flex w-full justify-center lg:hidden'>
              <DataTablePagination table={table} isServerSide isCompact />
            </div>

            {!isConverted && (
              <CanView subject={PERMISSIONS_CODES.LEAD_STAGE_UPDATES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                <TooltipWrapper label='Update Stage'>
                  <Button type='button' onClick={() => handleOpenUpdateDialog('add')}>
                    <Icons.stage /> Update Stage
                  </Button>
                </TooltipWrapper>
              </CanView>
            )}

            <DataTableRefreshButton onRefresh={refreshTable} isLoading={dataTableStageUpdateSvr.isLoading} />
          </div>
        </div>

        <Separator className='mt-4' />
      </div>

      <DataTableContainer>
        <DataTableToolbar>
          <DataTableColumnFilterWrapper>
            <DataTableGlobalSearch table={table} isLoading={dataTableStageUpdateSvr.isLoading} />
            <DataTableColumnFilter
              column={table.getColumn('prevStageName')}
              title='Previous Stage'
              isLoading={dataTableStageUpdateSvr.isLoading || stages.isLoading}
            />
            <DataTableColumnFilter
              column={table.getColumn('newStageName')}
              title='New Stage'
              isLoading={dataTableStageUpdateSvr.isLoading || stages.isLoading}
            />
            <DataTableColumnDateFilter
              column={table.getColumn('createdAt')}
              title='Created At'
              isLoading={dataTableStageUpdateSvr.isLoading}
            />
            <DataTableColumnDateFilter
              column={table.getColumn('updatedAt')}
              title='Last Activity At'
              isLoading={dataTableStageUpdateSvr.isLoading}
            />
          </DataTableColumnFilterWrapper>
        </DataTableToolbar>

        <div className='min-h-0 flex-1 overflow-y-auto p-1'>
          {dataTableStageUpdateSvr.isLoading ? (
            <div className='text-muted-foreground flex h-full min-h-80 items-center justify-center gap-2 py-10 text-sm'>
              <Icons.spinner className='size-4 animate-spin' />
              <h3 className='text-base font-semibold'>Loading...</h3>
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              title='No stage updates yet'
              description={
                isConverted
                  ? 'This lead is a customer now, its stage no longer changes.'
                  : 'Use Update Stage to move this lead and record why.'
              }
            />
          ) : (
            rows.map((row, index) => (
              <RecordUpdateCard
                key={row.id}
                prev={row.original.prevStage}
                next={row.original.newStage}
                remarks={row.original.remarks}
                createdAt={row.original.createdAt}
                createdByName={row.original.createdByUser?.name}
                updatedAt={row.original.updatedAt}
                updatedByName={row.original.updatedByUser?.name}
                actions={getRowActions(row.original)}
                isLast={index === rows.length - 1}
                highlight={globalFilter}
              />
            ))
          )}
        </div>

        <DataTablePagination table={table} isServerSide className='max-lg:hidden' />
      </DataTableContainer>

      {/* //* mounted only while open so the picker data is fetched on demand */}
      {isUpdateDialogOpen && (
        <LeadStageUpdateForm
          isOpen={isUpdateDialogOpen}
          lead={lead}
          stageUpdate={stageUpdateById.data}
          isLoading={stageUpdateById.isLoading}
          onClose={handleCloseUpdateDialog}
          onSuccess={handleSuccess}
        />
      )}
    </>
  )
}
