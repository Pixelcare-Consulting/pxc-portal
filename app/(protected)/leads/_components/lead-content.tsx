'use client'

import { useContext, useState } from 'react'
import { useRouter } from 'nextjs-toploader/app'
import { useAction } from 'next-safe-action/hooks'
import { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'

import { deleteLead, getDataTableLeadsSvrClient, LeadWithInclude, restoreLead } from '@/actions/lead'
import { useDataTableLeadsSvr } from '@/hooks/safe-actions/lead'
import { DataTable } from '@/components/data-table/data-table'
import {
  DataTableActionsCellWrapper,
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
import DataTableImportButton from '@/components/data-table/data-table-import-button'
import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import Header from '@/components/header'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import ContentWrapper from '@/components/content-wrapper'
import AlertModal from '@/components/alert-modal'
import CanView from '@/components/rbac/can-view'
import RelationLink from '@/components/relation-link'
import { useDataTableServer } from '@/hooks/use-data-table-server'
import { useConfirmAction } from '@/hooks/use-confirm-action'
import { useDisclosure } from '@/hooks/use-disclosure'
import { dateFilterFn, getSoftDeletedRowClassName, multiSelectFilterFn } from '@/lib/data-table'
import { toBadgeVariant } from '@/lib/color'
import { formatDate } from '@/lib/utils'
import { exportToExcel } from '@/lib/xlsx'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { FilterOption } from '@/types/data-table'
import DataTableRowActions, { DataTableRowAction } from '@/components/data-table/data-table-row-actions'
import { AbilityContext } from '@/contexts/ability'
import DataTableViewModeToggle from '@/components/data-table/data-table-view-mode-toggle'
import KanbanBoard from '@/components/kanban/kanban-board'
import { useKanbanLeads } from '@/hooks/safe-actions/lead'
import { useViewMode } from '@/hooks/use-view-mode'
import { LEAD_SAP_STATUS, LEAD_SAP_STATUS_FILTER_ID, LEAD_SAP_STATUS_OPTIONS, LEAD_STAGE_CODES } from '@/constants/lead'
import { toLeadSapStatusLabel } from '@/lib/lead'
import { KanbanStage } from '@/types/kanban'
import LeadStageUpdateForm from './lead-stage-update-form'
import ConvertLeadDialog from './convert-lead-dialog'
import LeadKanbanCard from './lead-kanban-card'
import LeadImportModal from './lead-import-modal'

type LeadContentProps = {
  options: { stage: FilterOption[]; source: FilterOption[]; priority: FilterOption[]; industry: FilterOption[] }
  userCode: number | null
  dbCode: string | null
  isDefaultStageInSap: boolean
}

type LeadTarget = { code: number; name: string; cardCode?: string | null }

export default function LeadContent({ options, userCode, dbCode, isDefaultStageInSap }: LeadContentProps) {
  const router = useRouter()

  const importModal = useDisclosure()

  const DATA_TABLE_UNIQUE_KEY = 'leads'

  const deleteConfirm = useConfirmAction<LeadTarget>()
  //* the row whose stage is being updated, the modal opens while it is set
  const [stageTarget, setStageTarget] = useState<LeadWithInclude | null>(null)

  const restoreConfirm = useConfirmAction<LeadTarget>()

  //* the row being converted, the dialog opens while it is set
  const [convertTarget, setConvertTarget] = useState<LeadWithInclude | null>(null)

  //* a card dropped on another stage, the stage form opens locked to it
  const [dropTarget, setDropTarget] = useState<{ lead: LeadWithInclude; toStageCode: string } | null>(null)

  const [viewMode, setViewMode] = useViewMode(['kanban', 'table'], 'kanban')
  const isKanban = viewMode === 'kanban'

  const ability = useContext(AbilityContext)

  const getRowActions = (lead: LeadWithInclude): DataTableRowAction[] => {
    const { code, name, cardCode, convertedAt } = lead

    const isConverted = !!convertedAt
    const cardQuery = cardCode ? `cardCode=${encodeURIComponent(cardCode)}&cardName=${encodeURIComponent(name)}` : ''

    return [
      {
        label: 'Manage Stage Updates',
        icon: <Icons.stage />,
        items: [
          {
            label: 'View Stage Updates',
            icon: <Icons.eye />,
            subject: PERMISSIONS_CODES.LEAD_STAGE_UPDATES,
            action: PERMISSIONS_ALLOWED_ACTIONS.VIEW,
            onClick: () => router.push(`/leads/${code}/view?tab=1`)
          },
          {
            label: 'Update Stage',
            icon: <Icons.stage />,
            //* only convert to customer moves a converted lead
            isHidden: isConverted,
            subject: PERMISSIONS_CODES.LEAD_STAGE_UPDATES,
            action: PERMISSIONS_ALLOWED_ACTIONS.CREATE,
            onClick: () => setStageTarget(lead)
          }
        ]
      },
      {
        label: 'Convert to Customer',
        icon: <Icons.handshake />,
        //* needs a sap lead, and edit on leads on top of create on business partners
        isHidden: isConverted || !cardCode || !ability?.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.LEADS),
        subject: PERMISSIONS_CODES.BUSINESS_PARTNERS,
        action: PERMISSIONS_ALLOWED_ACTIONS.CREATE,
        onClick: () => setConvertTarget(lead)
      },
      {
        label: 'Create Quotation',
        icon: <Icons.recieptText />,
        isHidden: !cardCode,
        subject: PERMISSIONS_CODES.SALES_QUOTATIONS,
        action: PERMISSIONS_ALLOWED_ACTIONS.CREATE,
        onClick: () => router.push(`/sales-quotations/add?${cardQuery}`)
      },
      {
        label: 'Add Opportunity',
        icon: <Icons.briefcase />,
        subject: PERMISSIONS_CODES.OPPORTUNITIES,
        action: PERMISSIONS_ALLOWED_ACTIONS.CREATE,
        //* a converted lead's new opportunities go to its customer
        onClick: () => router.push(isConverted ? `/opportunities/add?${cardQuery}` : `/opportunities/add?leadCode=${code}&leadName=${encodeURIComponent(name)}`)
      }
    ]
  }

  //* a card has no inline buttons, so view, edit and delete lead its menu
  const getCardActions = (lead: LeadWithInclude): DataTableRowAction[] => {
    const { code, name, cardCode, convertedAt, deletedAt } = lead
    const subject = PERMISSIONS_CODES.LEADS

    if (deletedAt) {
      return [{ label: 'Restore', icon: <Icons.restore />, subject, action: PERMISSIONS_ALLOWED_ACTIONS.RESTORE, onClick: () => restoreConfirm.open({ code, name }) }] // prettier-ignore
    }

    return [
      { label: 'View', icon: <Icons.eye />, subject, action: PERMISSIONS_ALLOWED_ACTIONS.VIEW, onClick: () => router.push(`/leads/${code}/view`) },
      { label: 'Edit', icon: <Icons.pencil />, isHidden: !!convertedAt, subject, action: PERMISSIONS_ALLOWED_ACTIONS.EDIT, onClick: () => router.push(`/leads/${code}`) }, // prettier-ignore
      { label: 'Delete', icon: <Icons.trash />, isHidden: !!convertedAt, isDestructive: true, subject, action: PERMISSIONS_ALLOWED_ACTIONS.DELETE, onClick: () => deleteConfirm.open({ code, name, cardCode }) }, // prettier-ignore
      ...getRowActions(lead)
    ]
  }

  const textColumn = (key: keyof LeadWithInclude & string, title: string): ColumnDef<LeadWithInclude> => ({
    accessorKey: key,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} />,
    cell: ({ row: { original } }) => <DataTableTextCell value={original[key] as string | null} highlight={table.getState().globalFilter} />,
    meta: { title, exportValue: (row) => (row[key] as string | null) ?? '' }
  })

  const columns: ColumnDef<LeadWithInclude>[] = [
    {
      accessorKey: 'code',
      header: ({ column }) => <DataTableColumnHeader column={column} title='ID' />,
      cell: ({ row: { original } }) => <DataTableNumberCell value={original.code} highlight={table.getState().globalFilter} />,
      meta: { title: 'ID', exportValue: (row) => row.code }
    },
    textColumn('legacyCode', 'Legacy ID'),
    textColumn('name', 'Name'),
    textColumn('contactName', 'Contact'),
    textColumn('email', 'Email'),
    textColumn('mobilePhone', 'Mobile'),
    {
      accessorFn: (row) => row.stage.name,
      accessorKey: 'stageName',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Stage' />,
      cell: ({ row: { original } }) => (
        <Badge variant={toBadgeVariant(original.stage.color)}>
          <DataTableTextCell value={original.stage.name} highlight={table.getState().globalFilter} />
        </Badge>
      ),
      meta: { title: 'Stage', options: options.stage, exportValue: (row) => row.stage.name }
    },
    {
      accessorFn: (row) => row.source?.name ?? '',
      accessorKey: 'sourceName',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Source' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.source?.name} highlight={table.getState().globalFilter} />,
      meta: { title: 'Source', options: options.source, exportValue: (row) => row.source?.name ?? '' }
    },
    {
      accessorFn: (row) => row.priority?.name ?? '',
      accessorKey: 'priorityName',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Priority' />,
      cell: ({ row: { original } }) =>
        original.priority ? (
          <Badge variant={toBadgeVariant(original.priority.color)}>
            <DataTableTextCell value={original.priority.name} highlight={table.getState().globalFilter} />
          </Badge>
        ) : null,
      meta: { title: 'Priority', options: options.priority, exportValue: (row) => row.priority?.name ?? '' }
    },
    {
      accessorFn: (row) => row.industry?.name ?? '',
      accessorKey: 'industryName',
      filterFn: multiSelectFilterFn,
      enableSorting: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Industry' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.industry?.name} highlight={table.getState().globalFilter} />,
      meta: { title: 'Industry', options: options.industry, exportValue: (row) => row.industry?.name ?? '' }
    },
    {
      accessorFn: (row) => row.handledBy?.name ?? '',
      accessorKey: 'handledByName',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Handled By' />,
      cell: ({ row: { original } }) => <DataTableTextCell value={original.handledBy?.name} highlight={table.getState().globalFilter} />,
      meta: { title: 'Handled By', exportValue: (row) => row.handledBy?.name ?? '' }
    },
    textColumn('salesPersonName', 'Sales Employee'),
    {
      accessorKey: 'cardCode',
      header: ({ column }) => <DataTableColumnHeader column={column} title='SAP Code' />,
      //* the bp module 404s sap leads, so only a customer links there
      cell: ({ row: { original } }) =>
        original.cardCode && original.convertedAt ? (
          <RelationLink href={`/business-partners/${encodeURIComponent(original.cardCode)}/view`}>
            <DataTableTextCell value={original.cardCode} highlight={table.getState().globalFilter} />
          </RelationLink>
        ) : original.cardCode ? (
          <DataTableTextCell value={original.cardCode} highlight={table.getState().globalFilter} />
        ) : (
          <Badge variant='blue'>{LEAD_SAP_STATUS.PORTAL_ONLY}</Badge>
        ),
      meta: { title: 'SAP Code', exportValue: (row) => row.cardCode ?? '' }
    },
    //* worked out from the sap code, so the server can filter it but not sort it
    {
      id: LEAD_SAP_STATUS_FILTER_ID,
      accessorFn: toLeadSapStatusLabel,
      filterFn: multiSelectFilterFn,
      enableSorting: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='SAP Status' />,
      cell: ({ row: { original } }) => toLeadSapStatusLabel(original),
      meta: { title: 'SAP Status', options: LEAD_SAP_STATUS_OPTIONS, exportValue: toLeadSapStatusLabel }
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
      minSize: 140,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Actions' className='text-center' />,
      cell: ({ row: { original } }) => {
        const { code, name, cardCode, deletedAt, convertedAt } = original

        return (
          <DataTableActionsCellWrapper>
            {!deletedAt ? (
              <>
                <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                  <TooltipWrapper label='View'>
                    <Button variant='ghost' size='icon-sm' onClick={() => router.push(`/leads/${code}/view`)}>
                      <Icons.eye className='text-muted-foreground size-4' />
                    </Button>
                  </TooltipWrapper>
                </CanView>

                {/* //* a converted lead can only be viewed */}
                {!convertedAt && (
                  <>
                    <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                      <TooltipWrapper label='Edit'>
                        <Button variant='ghost' size='icon-sm' onClick={() => router.push(`/leads/${code}`)}>
                          <Icons.pencil className='text-muted-foreground size-4' />
                        </Button>
                      </TooltipWrapper>
                    </CanView>

                    <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.DELETE}>
                      <TooltipWrapper label='Delete'>
                        <Button variant='ghost' size='icon-sm' onClick={() => deleteConfirm.open({ code, name, cardCode })}>
                          <Icons.trash className='text-destructive size-4' />
                        </Button>
                      </TooltipWrapper>
                    </CanView>
                  </>
                )}

                {/* //* view, edit and delete stay inline, the rest ride in an overflow menu */}
                <DataTableRowActions actions={getRowActions(original)} />
              </>
            ) : (
              <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
                <TooltipWrapper label='Restore'>
                  <Button variant='ghost' size='icon-sm' onClick={() => restoreConfirm.open({ code, name })}>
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
    initialState: {
      ...DEFAULT_TABLE_INITIAL_STATE,
      columnVisibility: { [LEAD_SAP_STATUS_FILTER_ID]: false, createdAt: false, updatedAt: false }
    },
    getRowId: (row) => row.id
  })

  const dataTableLeadsSvr = useDataTableLeadsSvr(params, { setData, setRowCount }, [refreshKey])
  const dataTableLeadsSvrExport = useAction(getDataTableLeadsSvrClient)
  const deleteLeadAction = useAction(deleteLead)
  const restoreLeadAction = useAction(restoreLead)

  const board = useKanbanLeads(
    { globalFilter: params.globalFilter, columnFilters: params.columnFilters, isShowDeleted: params.isShowDeleted },
    isKanban,
    refreshKey
  )

  const canUpdateStage = !!ability?.can(PERMISSIONS_ALLOWED_ACTIONS.CREATE, PERMISSIONS_CODES.LEAD_STAGE_UPDATES)

  //* both views reload after a change, the board only while it shows
  const refetchView = () => {
    refetch()
    if (isKanban) board.refetch()
  }

  //* only convert to customer moves a lead into converted
  const getDropBlockedLabel = (stage: KanbanStage) => (stage.code === LEAD_STAGE_CODES.CONVERTED ? 'Use Convert to Customer' : null)

  const handleStageDropSuccess = (cardCode?: string | null) => {
    //* the move may have created the sap lead, the card drops its portal only badge
    if (dropTarget) board.moveCard(dropTarget.lead.code, dropTarget.toStageCode, cardCode ? () => ({ cardCode }) : undefined)
    refetch()
  }

  const handleExport = async () => {
    const visibleColumns = table.getVisibleLeafColumns().filter((column) => column.id !== 'actions' && column.columnDef.meta?.exportValue)

    if (visibleColumns.length === 0) {
      toast.error('No columns available to export!')
      return
    }

    const headers = visibleColumns.map((column) => column.columnDef.meta?.title ?? column.id)

    toast.promise(dataTableLeadsSvrExport.executeAsync({ ...params, isExport: true }), {
      loading: 'Preparing export...',
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to export leads!', unExpectedError: true }

        const rows = result.data.map((row) => visibleColumns.map((column) => column.columnDef.meta!.exportValue!(row)))

        exportToExcel({
          fileName: `${DATA_TABLE_UNIQUE_KEY.toUpperCase()}-${formatDate(new Date(), 'yyyy-MM-dd-HHmmss')}.xlsx`,
          sheetName: 'EXPORTED_DATA',
          headers,
          rows
        })

        return 'Leads exported successfully!'
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  const runConfirmed = (
    confirm: typeof deleteConfirm,
    execute: (input: { code: number }) => Promise<any>,
    labels: { loading: string; failed: string }
  ) => {
    if (!confirm.target?.code) return

    const { code } = confirm.target
    confirm.close()

    toast.promise(execute({ code }), {
      loading: labels.loading,
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: labels.failed, unExpectedError: true }

        if (!result.error) {
          refetchView()
          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  const handleConfirmDelete = () =>
    runConfirmed(deleteConfirm, deleteLeadAction.executeAsync, { loading: 'Deleting lead...', failed: 'Failed to delete lead!' })

  const handleConfirmRestore = () =>
    runConfirmed(restoreConfirm, restoreLeadAction.executeAsync, { loading: 'Restoring lead...', failed: 'Failed to restore lead!' })

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header title='Leads' description='Track prospects before they become customers'>
        <div className='flex w-full flex-wrap items-center justify-center gap-2 lg:ml-auto lg:w-auto lg:justify-end'>
          {/* //* the paging rides in the header on a phone, its own row once space runs out */}
          {!isKanban && (
            <div className='order-last flex w-full justify-center lg:hidden'>
              <DataTablePagination table={table} isServerSide isCompact />
            </div>
          )}

          <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
            <TooltipWrapper label='Add Lead'>
              <Button type='button' onClick={() => router.push('/leads/add')}>
                <Icons.plus /> Add Lead
              </Button>
            </TooltipWrapper>
          </CanView>

          <div className='flex shrink-0 items-center gap-2'>
            <DataTableViewModeToggle viewMode={viewMode} onViewModeChange={setViewMode} modes={['kanban', 'table']} />

            <DataTableRefreshButton onRefresh={refreshTable} isLoading={isKanban ? board.isLoading : dataTableLeadsSvr.isLoading} />

            {/* //* only a user who can restore sees deleted leads, the server checks it too */}
            <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
              <DataTableShowDeletedToggle
                isShowDeleted={isShowDeleted}
                onToggle={setIsShowDeleted}
                isLoading={isKanban ? board.isLoading : dataTableLeadsSvr.isLoading}
              />
            </CanView>

            <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.IMPORT}>
              <DataTableImportButton onImport={importModal.onOpen} />
            </CanView>

            <CanView subject={PERMISSIONS_CODES.LEADS} action={PERMISSIONS_ALLOWED_ACTIONS.EXPORT}>
              <DataTableExportButton onExport={handleExport} isLoading={dataTableLeadsSvrExport.isExecuting} />
            </CanView>

            {!isKanban && (
              <>
                <DataTableViewOptions table={table} isHideLabel align='end' />
                <DataTableActionsOptions table={table} isHideLabel />
              </>
            )}
          </div>
        </div>
      </Header>

      <ContentWrapper>
        <DataTableContainer>
          <DataTableToolbar>
            <DataTableColumnFilterWrapper>
              <DataTableGlobalSearch table={table} isLoading={dataTableLeadsSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('stageName')} title='Stage' isLoading={dataTableLeadsSvr.isLoading} />
              <DataTableColumnFilter
                column={table.getColumn(LEAD_SAP_STATUS_FILTER_ID)}
                title='SAP Status'
                isLoading={dataTableLeadsSvr.isLoading}
              />
              <DataTableColumnFilter column={table.getColumn('sourceName')} title='Source' isLoading={dataTableLeadsSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('priorityName')} title='Priority' isLoading={dataTableLeadsSvr.isLoading} />
              <DataTableColumnFilter column={table.getColumn('industryName')} title='Industry' isLoading={dataTableLeadsSvr.isLoading} />
              <DataTableColumnDateFilter column={table.getColumn('createdAt')} title='Created At' isLoading={dataTableLeadsSvr.isLoading} />
              <DataTableColumnDateFilter column={table.getColumn('updatedAt')} title='Updated At' isLoading={dataTableLeadsSvr.isLoading} />
            </DataTableColumnFilterWrapper>
          </DataTableToolbar>

          {isKanban ? (
            <div className='min-h-0 flex-1'>
              <KanbanBoard
                columns={board.columns}
                isLoading={board.isLoading}
                loadingStageCode={board.loadingStageCode}
                emptyLabel='No leads'
                onLoadMore={board.loadMore}
                getHref={(lead) => `/leads/${lead.code}/view`}
                canDrag={(lead) => canUpdateStage && !lead.convertedAt}
                getDropBlockedLabel={getDropBlockedLabel}
                onDrop={(lead, toStage) => setDropTarget({ lead, toStageCode: toStage.code })}
                renderCard={(lead) => <LeadKanbanCard lead={lead} actions={getCardActions(lead)} />}
              />
            </div>
          ) : (
            <DataTable
              table={table}
              isLoading={dataTableLeadsSvr.isLoading}
              isServerSide
              getRowClassName={getSoftDeletedRowClassName}
              paginationClassName='max-lg:hidden'
            />
          )}
        </DataTableContainer>
      </ContentWrapper>

      {dropTarget && (
        <LeadStageUpdateForm
          isOpen={!!dropTarget}
          lead={dropTarget.lead}
          stageUpdate={null}
          presetStageCode={dropTarget.toStageCode}
          onClose={() => setDropTarget(null)}
          onSuccess={handleStageDropSuccess}
          onConflict={board.refetch}
        />
      )}

      {stageTarget && (
        <LeadStageUpdateForm
          isOpen={!!stageTarget}
          lead={stageTarget}
          stageUpdate={null}
          onClose={() => setStageTarget(null)}
          onSuccess={refetchView}
          onConflict={refetchView}
        />
      )}

      {convertTarget && (
        <ConvertLeadDialog
          isOpen={!!convertTarget}
          lead={convertTarget}
          onClose={() => setConvertTarget(null)}
          onSuccess={() => {
            setConvertTarget(null)
            refetchView()
          }}
        />
      )}

      <LeadImportModal
        isOpen={importModal.isOpen}
        userCode={userCode}
        dbCode={dbCode}
        isDefaultStageInSap={isDefaultStageInSap}
        onClose={importModal.onClose}
        onImported={refetchView}
      />

      <AlertModal
        isOpen={deleteConfirm.isOpen}
        title='Are you sure?'
        description={`Are you sure you want to delete the lead "${deleteConfirm.target?.name}"?${deleteConfirm.target?.cardCode ? ' Its SAP lead stays in SAP.' : ''}`}
        onConfirm={handleConfirmDelete}
        onConfirmText='Delete'
        onCancel={deleteConfirm.close}
      />

      <AlertModal
        isOpen={restoreConfirm.isOpen}
        title='Are you sure?'
        description={`Are you sure you want to restore the lead "${restoreConfirm.target?.name}"?`}
        onConfirm={handleConfirmRestore}
        onConfirmText='Restore'
        onCancel={restoreConfirm.close}
      />
    </div>
  )
}
