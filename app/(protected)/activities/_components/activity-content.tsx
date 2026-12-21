'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'nextjs-toploader/app'
import { useAction } from 'next-safe-action/hooks'
import { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'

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
import DataTableRowActions, { DataTableRowAction } from '@/components/data-table/data-table-row-actions'
import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import Header from '@/components/header'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import ContentWrapper from '@/components/content-wrapper'
import AlertModal from '@/components/alert-modal'
import CanView from '@/components/rbac/can-view'
import { AvatarList } from '@/components/avatar-list'
import { useDataTableServer } from '@/hooks/use-data-table-server'
import { useConfirmAction } from '@/hooks/use-confirm-action'
import { useDataTableActivitiesSvr } from '@/hooks/safe-actions/activity'
import { useRefCommons } from '@/hooks/safe-actions/references'
import { dateFilterFn, getSoftDeletedRowClassName, multiSelectFilterFn } from '@/lib/data-table'
import { formatEventSchedule, formatTaskDue, isTaskOverdue } from '@/lib/calendar-event'
import { toBadgeVariant } from '@/lib/color'
import { cn, formatDate } from '@/lib/utils'
import { exportToExcel } from '@/lib/xlsx'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import {
  ACTIVITY_OVERDUE_FILTER_ID,
  ACTIVITY_OVERDUE_OPTIONS,
  ACTIVITY_TYPE_OPTIONS,
  CALENDAR_EVENT_TYPE_CODES,
  TASK_STATUS_OPTIONS
} from '@/constants/activity'
import CancelReasonModal from '@/components/cancel-reason-modal'
import { logger } from '@/lib/logger'
import {
  ActivityWithInclude,
  cancelActivityClient,
  completeActivityClient,
  deleteActivityClient,
  getDataTableActivitiesSvrClient,
  reopenActivityClient,
  restoreActivityClient
} from '@/actions/activity'
import type { CancelReasonForm } from '@/schema/common'
import { TaskStatusBadge } from './activity-list-item'

type ActivityContentProps = { currentUserCode: number | null; isSuperUser: boolean }

type ActivityTarget = { code: number; title: string }

//* the when column, a task shows its due
function toScheduleLabel(activity: ActivityWithInclude) {
  const { calendarEvent } = activity

  return activity.type === 'TASK'
    ? formatTaskDue(calendarEvent.startDate, calendarEvent.isAllDay)
    : formatEventSchedule(calendarEvent.startDate, calendarEvent.endDate, calendarEvent.isAllDay)
}

//* the overdue column, an open task past its due time
function toOverdueLabel(activity: ActivityWithInclude) {
  const { calendarEvent } = activity

  //! an event has a status too, but it is never overdue
  if (activity.type !== 'TASK') return 'No'

  return isTaskOverdue({ status: activity.status, dueDate: calendarEvent.startDate, isAllDay: calendarEvent.isAllDay }) ? 'Yes' : 'No'
}

function toPeople(activity: ActivityWithInclude) {
  if (activity.type === 'TASK') return activity.assignee ? [activity.assignee] : []
  return activity.calendarEvent.participants.map((participant) => participant.user)
}

type StatusResponse = { data?: { error: boolean; message: string } } | undefined

export default function ActivityContent({ currentUserCode, isSuperUser }: ActivityContentProps) {
  const router = useRouter()

  const DATA_TABLE_UNIQUE_KEY = 'activities'

  const deleteConfirm = useConfirmAction<ActivityTarget>()
  const restoreConfirm = useConfirmAction<ActivityTarget>()
  const cancelConfirm = useConfirmAction<ActivityWithInclude>()
  const reopenConfirm = useConfirmAction<ActivityWithInclude>()

  const canAssign = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.ASSIGN, isReturnBoolean: true })

  const priorities = useRefCommons('RefPriority')
  const eventTypes = useRefCommons('RefCalendarEventType')

  const priorityOptions = useMemo(() => priorities.data.map((p) => ({ label: p.name, value: p.name })), [priorities.data])

  const eventTypeOptions = useMemo(
    () =>
      eventTypes.data
        .filter((eventType) => eventType.code !== CALENDAR_EVENT_TYPE_CODES.TASK)
        .map((eventType) => ({ label: eventType.name, value: eventType.name })),
    [eventTypes.data]
  )

  //* done needs the assignee or a user who can assign
  const canMarkDone = (activity: ActivityWithInclude) =>
    activity.type === 'TASK' &&
    !activity.deletedAt &&
    activity.status === 'OPEN' &&
    (canAssign || activity.assigneeCode === currentUserCode)

  //* a task follows its status, an event its cancel flag
  const isClosed = (activity: ActivityWithInclude) =>
    activity.type === 'TASK' ? activity.status !== 'OPEN' : activity.calendarEvent.isCancelled

  const getRowActions = (activity: ActivityWithInclude): DataTableRowAction[] => [
    {
      label: 'Mark as done',
      icon: <Icons.check />,
      subject: PERMISSIONS_CODES.ACTIVITIES,
      action: PERMISSIONS_ALLOWED_ACTIONS.COMPLETE,
      isHidden: !canMarkDone(activity),
      onClick: () => handleComplete(activity)
    },
    {
      label: 'Reopen',
      icon: <Icons.restore />,
      subject: PERMISSIONS_CODES.ACTIVITIES,
      action: PERMISSIONS_ALLOWED_ACTIONS.REOPEN,
      isHidden: !!activity.deletedAt || !isClosed(activity),
      onClick: () => reopenConfirm.open(activity)
    },
    {
      label: activity.type === 'TASK' ? 'Cancel task' : 'Cancel event',
      icon: <Icons.ban />,
      subject: PERMISSIONS_CODES.ACTIVITIES,
      action: PERMISSIONS_ALLOWED_ACTIONS.CANCEL,
      isHidden: !!activity.deletedAt || isClosed(activity),
      onClick: () => cancelConfirm.open(activity)
    }
  ]

  const columns: ColumnDef<ActivityWithInclude>[] = [
    {
      accessorKey: 'code',
      header: ({ column }) => <DataTableColumnHeader column={column} title='ID' />,
      cell: ({ row: { original } }) => <DataTableNumberCell value={original.code} highlight={table.getState().globalFilter} />,
      meta: { title: 'ID', exportValue: (row) => row.code }
    },
    {
      accessorKey: 'title',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Title' />,
      cell: ({ row: { original } }) => (
        <div className='flex max-w-80 min-w-40 flex-col'>
          <span className={cn((original.status === 'DONE' || original.calendarEvent.isCancelled) && 'text-muted-foreground line-through')}>
            <DataTableTextCell value={original.title} highlight={table.getState().globalFilter} />
          </span>
          {original.description && (
            <span className='text-muted-foreground line-clamp-1 text-xs'>
              <DataTableTextCell value={original.description} highlight={table.getState().globalFilter} />
            </span>
          )}
        </div>
      ),
      meta: { title: 'Title', exportValue: (row) => row.title }
    },
    {
      accessorKey: 'type',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Type' />,
      cell: ({ row: { original } }) => ACTIVITY_TYPE_OPTIONS.find((option) => option.value === original.type)?.label,
      meta: { title: 'Type', options: ACTIVITY_TYPE_OPTIONS, exportValue: (row) => row.type }
    },
    {
      accessorFn: (row) => row.opportunity?.title,
      accessorKey: 'opportunityTitle',
      header: ({ column }) => <DataTableColumnHeader column={column} title='Opportunity' />,
      cell: ({ row: { original } }) => {
        const { opportunity } = original

        //* a general activity has no opportunity
        if (!opportunity) return null

        return (
          <Link href={`/opportunities/${opportunity.code}/view?tab=2`} className='text-primary hover:underline'>
            <DataTableTextCell value={opportunity.title} highlight={table.getState().globalFilter} />
          </Link>
        )
      },
      meta: { title: 'Opportunity', exportValue: (row) => row.opportunity?.title ?? '' }
    },
    {
      accessorKey: 'sortDate',
      filterFn: dateFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Due / When' />,
      cell: ({ row: { original } }) => {
        const isOverdue = !original.deletedAt && toOverdueLabel(original) === 'Yes'

        //* same overdue look as the timeline
        return (
          <span className={cn('whitespace-nowrap', isOverdue && 'text-destructive font-medium')}>
            {toScheduleLabel(original)}
            {isOverdue && (
              <Badge className='ml-2' variant='soft-red'>
                Overdue
              </Badge>
            )}
          </span>
        )
      },
      meta: { title: 'Due / When', exportValue: (row) => toScheduleLabel(row) }
    },
    {
      accessorKey: 'status',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Status' />,
      cell: ({ row: { original } }) => (original.status ? <TaskStatusBadge status={original.status} /> : null),
      meta: { title: 'Status', options: TASK_STATUS_OPTIONS, exportValue: (row) => row.status ?? '' }
    },
    //* worked out from the due time, so the server can filter it but not sort it
    {
      id: ACTIVITY_OVERDUE_FILTER_ID,
      accessorFn: toOverdueLabel,
      filterFn: multiSelectFilterFn,
      enableSorting: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Overdue' />,
      cell: ({ row: { original } }) => toOverdueLabel(original),
      meta: { title: 'Overdue', options: ACTIVITY_OVERDUE_OPTIONS, exportValue: toOverdueLabel }
    },
    {
      accessorFn: (row) => row.priority?.name,
      accessorKey: 'priorityName',
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Priority' />,
      cell: ({ row: { original } }) =>
        original.priority ? <Badge variant={toBadgeVariant(original.priority.color)}>{original.priority.name}</Badge> : null,
      meta: { title: 'Priority', options: priorityOptions, exportValue: (row) => row.priority?.name ?? '' }
    },
    {
      accessorFn: (row) => row.calendarEvent.type.name,
      accessorKey: 'eventTypeName',
      enableSorting: false,
      filterFn: multiSelectFilterFn,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Event Type' />,
      cell: ({ row: { original } }) =>
        original.type === 'EVENT' ? (
          <Badge variant={toBadgeVariant(original.calendarEvent.type.color)}>{original.calendarEvent.type.name}</Badge>
        ) : null,
      meta: {
        title: 'Event Type',
        options: eventTypeOptions,
        exportValue: (row) => (row.type === 'EVENT' ? row.calendarEvent.type.name : '')
      }
    },
    {
      accessorKey: 'people',
      enableSorting: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Assignee / Participants' />,
      cell: ({ row: { original } }) => <AvatarList users={toPeople(original)} />,
      meta: {
        title: 'Assignee / Participants',
        exportValue: (row) =>
          toPeople(row)
            .map((user) => user.name)
            .join(', ')
      }
    },
    {
      accessorFn: (row) => row.calendarEvent.cancelReason,
      accessorKey: 'cancelReason',
      enableSorting: false,
      header: ({ column }) => <DataTableColumnHeader column={column} title='Cancel Reason' />,
      cell: ({ row: { original } }) =>
        original.calendarEvent.cancelReason ? (
          <span className='line-clamp-2 max-w-80 min-w-40'>
            <DataTableTextCell value={original.calendarEvent.cancelReason} />
          </span>
        ) : null,
      meta: { title: 'Cancel Reason', exportValue: (row) => row.calendarEvent.cancelReason ?? '' }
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
        const { code, title, deletedAt, calendarEvent } = original

        return (
          <DataTableActionsCellWrapper>
            {!deletedAt ? (
              <>
                <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                  <TooltipWrapper label='View'>
                    <Button variant='ghost' size='icon-sm' onClick={() => router.push(`/activities/${code}/view`)}>
                      <Icons.eye className='text-muted-foreground size-4' />
                    </Button>
                  </TooltipWrapper>
                </CanView>

                {/* //* a cancelled one is reopened before it can be edited */}
                {!calendarEvent.isCancelled && (
                  <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
                    <TooltipWrapper label='Edit'>
                      <Button variant='ghost' size='icon-sm' onClick={() => router.push(`/activities/${code}`)}>
                        <Icons.pencil className='text-muted-foreground size-4' />
                      </Button>
                    </TooltipWrapper>
                  </CanView>
                )}

                <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.DELETE}>
                  <TooltipWrapper label='Delete'>
                    <Button variant='ghost' size='icon-sm' onClick={() => deleteConfirm.open({ code, title })}>
                      <Icons.trash className='text-destructive size-4' />
                    </Button>
                  </TooltipWrapper>
                </CanView>

                {/* //* view, edit and delete stay inline, status changes ride in an overflow menu */}
                <DataTableRowActions actions={getRowActions(original)} />
              </>
            ) : (
              <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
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
    initialState: {
      ...DEFAULT_TABLE_INITIAL_STATE,
      columnVisibility: { [ACTIVITY_OVERDUE_FILTER_ID]: false, cancelReason: false, createdAt: false, updatedAt: false }
    },
    getRowId: (row) => row.id
  })

  const dataTableActivitiesSvr = useDataTableActivitiesSvr(params, { setData, setRowCount }, [refreshKey])
  const dataTableActivitiesSvrExport = useAction(getDataTableActivitiesSvrClient)
  const completeAction = useAction(completeActivityClient)
  const cancelAction = useAction(cancelActivityClient)
  const reopenAction = useAction(reopenActivityClient)
  const deleteActivityAction = useAction(deleteActivityClient)
  const restoreActivityAction = useAction(restoreActivityClient)

  const isLoading = dataTableActivitiesSvr.isLoading

  const runStatusChange = (request: Promise<StatusResponse>, loading: string) => {
    toast.promise(request, {
      loading,
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to update the activity!', unExpectedError: true }

        if (!result.error) {
          refetch()
          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  const handleComplete = (activity: ActivityWithInclude) => {
    runStatusChange(completeAction.executeAsync({ code: activity.code }), 'Marking task as done...')
  }

  const handleConfirmCancel = async ({ reason }: CancelReasonForm) => {
    if (!cancelConfirm.target) return

    try {
      const result = (await cancelAction.executeAsync({ code: cancelConfirm.target.code, reason }))?.data

      if (!result) throw new Error('Failed to cancel the activity!')

      //! keep the dialog open on an error so the reason is not lost, unless it changed in another tab
      if (result.error) {
        toast.error(result.message)

        if (result.status === 409) {
          cancelConfirm.close()
          refetch()
        }

        return
      }

      toast.success(result.message)
      cancelConfirm.close()
      refetch()
    } catch (err) {
      logger.error(err, '[CANCEL_ACTIVITY_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  }

  const handleConfirmReopen = () => {
    if (!reopenConfirm.target) return

    const { code } = reopenConfirm.target
    reopenConfirm.close()

    runStatusChange(reopenAction.executeAsync({ code }), 'Reopening...')
  }

  const handleConfirmDelete = () => {
    if (!deleteConfirm.target) return

    const { code } = deleteConfirm.target
    deleteConfirm.close()

    toast.promise(deleteActivityAction.executeAsync({ code }), {
      loading: 'Deleting activity...',
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to delete activity!', unExpectedError: true }

        if (!result.error) {
          refetch()
          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  const handleConfirmRestore = () => {
    if (!restoreConfirm.target) return

    const { code } = restoreConfirm.target
    restoreConfirm.close()

    toast.promise(restoreActivityAction.executeAsync({ code }), {
      loading: 'Restoring activity...',
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to restore activity!', unExpectedError: true }

        if (!result.error) {
          refetch()
          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  const handleExport = async () => {
    const visibleColumns = table.getVisibleLeafColumns().filter((column) => column.id !== 'actions' && column.columnDef.meta?.exportValue)

    if (visibleColumns.length === 0) {
      toast.error('No columns available to export!')
      return
    }

    const headers = visibleColumns.map((column) => column.columnDef.meta?.title ?? column.id)

    toast.promise(dataTableActivitiesSvrExport.executeAsync({ ...params, isExport: true }), {
      loading: 'Preparing export...',
      success: (response) => {
        const result = response?.data

        if (!response || !result) throw { message: 'Failed to export activities!', unExpectedError: true }

        const rows = result.data.map((row) => visibleColumns.map((column) => column.columnDef.meta!.exportValue!(row)))

        exportToExcel({
          fileName: `${DATA_TABLE_UNIQUE_KEY.toUpperCase()}-${formatDate(new Date(), 'yyyy-MM-dd-HHmmss')}.xlsx`,
          sheetName: 'EXPORTED_DATA',
          headers,
          rows
        })

        return 'Activities exported successfully!'
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  return (
    <div className='flex h-full w-full flex-1 flex-col gap-5'>
      <Header
        title='Activities'
        description={
          isSuperUser
            ? 'Tasks and events across every opportunity. You see every activity.'
            : 'Tasks and events across every opportunity. You see tasks assigned to you, and events you take part in or created.'
        }
      >
        <div className='flex w-full flex-wrap items-center justify-center gap-2 lg:ml-auto lg:w-auto lg:justify-end'>
          {/* //* the paging rides in the header on a phone, its own row once space runs out */}
          <div className='order-last flex w-full justify-center lg:hidden'>
            <DataTablePagination table={table} isServerSide isCompact />
          </div>

          <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
            <DropdownMenu>
              <TooltipWrapper label='Add Activity'>
                <DropdownMenuTrigger asChild>
                  <Button type='button'>
                    <Icons.plus /> Add Activity
                  </Button>
                </DropdownMenuTrigger>
              </TooltipWrapper>

              <DropdownMenuContent className='w-auto min-w-32' align='end'>
                <DropdownMenuItem onClick={() => router.push('/activities/add?type=task')}>
                  <Icons.task /> Task
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push('/activities/add?type=event')}>
                  <Icons.event /> Event
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </CanView>

          <div className='flex shrink-0 items-center gap-2'>
            <DataTableRefreshButton onRefresh={refreshTable} isLoading={isLoading} />

            <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
              <DataTableShowDeletedToggle isShowDeleted={isShowDeleted} onToggle={setIsShowDeleted} isLoading={isLoading} />
            </CanView>

            <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.EXPORT}>
              <DataTableExportButton onExport={handleExport} isLoading={dataTableActivitiesSvrExport.isExecuting} />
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
              <DataTableGlobalSearch table={table} isLoading={isLoading} />
              <DataTableColumnFilter column={table.getColumn('type')} title='Type' isLoading={isLoading} />
              <DataTableColumnFilter column={table.getColumn('status')} title='Status' isLoading={isLoading} />
              <DataTableColumnFilter column={table.getColumn(ACTIVITY_OVERDUE_FILTER_ID)} title='Overdue' isLoading={isLoading} />
              <DataTableColumnFilter
                column={table.getColumn('priorityName')}
                title='Priority'
                isLoading={isLoading || priorities.isLoading}
              />
              <DataTableColumnFilter
                column={table.getColumn('eventTypeName')}
                title='Event Type'
                isLoading={isLoading || eventTypes.isLoading}
              />
              <DataTableColumnDateFilter column={table.getColumn('sortDate')} title='Due / When' isLoading={isLoading} />
              <DataTableColumnDateFilter column={table.getColumn('createdAt')} title='Created At' isLoading={isLoading} />
            </DataTableColumnFilterWrapper>
          </DataTableToolbar>

          <DataTable
            table={table}
            isLoading={isLoading}
            isServerSide
            getRowClassName={getSoftDeletedRowClassName}
            paginationClassName='max-lg:hidden'
          />
        </DataTableContainer>
      </ContentWrapper>

      <AlertModal
        isOpen={deleteConfirm.isOpen}
        title='Are you sure?'
        description={`Are you sure you want to delete the activity "${deleteConfirm.target?.title}"?`}
        onConfirm={handleConfirmDelete}
        onConfirmText='Delete'
        onCancel={deleteConfirm.close}
      />

      <AlertModal
        isOpen={restoreConfirm.isOpen}
        title='Are you sure?'
        description={`Are you sure you want to restore the activity "${restoreConfirm.target?.title}"?`}
        onConfirm={handleConfirmRestore}
        onConfirmText='Restore'
        onCancel={restoreConfirm.close}
      />

      <CancelReasonModal
        isOpen={cancelConfirm.isOpen}
        title={cancelConfirm.target?.type === 'EVENT' ? 'Cancel Event' : 'Cancel Task'}
        description={cancelConfirm.target ? `Say why "${cancelConfirm.target.title}" is being cancelled.` : undefined}
        isExecuting={cancelAction.isExecuting}
        onConfirm={handleConfirmCancel}
        onClose={cancelConfirm.close}
      />

      <AlertModal
        isOpen={reopenConfirm.isOpen}
        title={reopenConfirm.target?.type === 'EVENT' ? 'Reopen Event' : 'Reopen Task'}
        description={`Reopen "${reopenConfirm.target?.title ?? ''}"?${reopenConfirm.target?.calendarEvent.isCancelled ? ' Its cancel reason will be cleared.' : ''}`}
        onConfirm={handleConfirmReopen}
        onConfirmText='Reopen'
        onCancel={reopenConfirm.close}
      />
    </div>
  )
}
