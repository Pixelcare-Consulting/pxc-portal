'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'
import { useAction } from 'next-safe-action/hooks'
import { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'

import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import EmptyState from '@/components/empty-state'
import CanView from '@/components/rbac/can-view'
import LoadingButton from '@/components/forms/button-field'
import DataTableToolbar from '@/components/data-table/data-table-toolbar'
import DataTableGlobalSearch from '@/components/data-table/data-table-global-search'
import DataTableColumnFilterWrapper from '@/components/data-table/data-table-column-filter-wrapper'
import DataTableColumnFilter from '@/components/data-table/data-table-faceted-filter'
import DataTableColumnDateFilter from '@/components/data-table/data-table-column-date-filter'
import DataTableRefreshButton from '@/components/data-table/data-table-refresh-button'
import DataTableShowDeletedToggle from '@/components/data-table/data-table-show-deleted-toggle'
import { useDataTableServer } from '@/hooks/use-data-table-server'
import { useActivitiesPage, useActivityByCode } from '@/hooks/safe-actions/activity'
import { useRefCommons } from '@/hooks/safe-actions/references'
import { dateFilterFn, multiSelectFilterFn } from '@/lib/data-table'
import { isTaskOverdue } from '@/lib/calendar-event'
import { cn } from '@/lib/utils'
import { DEFAULT_TABLE_INITIAL_STATE } from '@/constants/data-table'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import {
  ACTIVITY_FORM_ADD,
  ACTIVITY_OVERDUE_FILTER_ID,
  ACTIVITY_OVERDUE_OPTIONS,
  ACTIVITY_SEARCH_PARAMS,
  ACTIVITY_TYPE_OPTIONS,
  CALENDAR_EVENT_TYPE_CODES,
  TASK_STATUS_OPTIONS
} from '@/constants/activity'
import { ActivityWithInclude, restoreActivityClient } from '@/actions/activity'
import type { ActivityType } from '@/prisma/generated/client'
import type { OpportunityDetail } from './view-opportunity'
import ActivityListItem from '@/app/(protected)/activities/_components/activity-list-item'
import ActivityPane from '@/app/(protected)/activities/_components/activity-pane'
import ActivityForm from '@/app/(protected)/activities/_components/activity-form'

type OpportunityActivityTimelineProps = { opportunity: OpportunityDetail; currentUserCode: number | null }

export default function OpportunityActivityTimeline({ opportunity, currentUserCode }: OpportunityActivityTimelineProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  //* the picked item and the open form live in the url
  const activityCode = Number(searchParams.get(ACTIVITY_SEARCH_PARAMS.ACTIVITY)) || null
  const formParam = searchParams.get(ACTIVITY_SEARCH_PARAMS.FORM)

  const canCreate = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.CREATE, isReturnBoolean: true })
  const canEdit = !!CanView({ subject: PERMISSIONS_CODES.ACTIVITIES, action: PERMISSIONS_ALLOWED_ACTIONS.EDIT, isReturnBoolean: true })

  //* only the super user's ability grants manage all
  const isSuperUser = !!CanView({ subject: 'all', action: 'manage', isReturnBoolean: true })

  const isAddForm = formParam === ACTIVITY_FORM_ADD.TASK || formParam === ACTIVITY_FORM_ADD.EVENT
  const editCode = !isAddForm && canEdit ? Number(formParam) || null : null

  //* a typed url only opens what the role can do
  const isFormOpen = isAddForm ? canCreate : !!editCode

  const [refreshKey, setRefreshKey] = useState(0)

  const priorities = useRefCommons('RefPriority')
  const eventTypes = useRefCommons('RefCalendarEventType')

  const priorityOptions = useMemo(() => priorities.data.map((p) => ({ label: p.name, value: p.code })), [priorities.data])

  const eventTypeOptions = useMemo(
    () =>
      eventTypes.data
        .filter((eventType) => eventType.code !== CALENDAR_EVENT_TYPE_CODES.TASK)
        .map((eventType) => ({ label: eventType.name, value: eventType.code })),
    [eventTypes.data]
  )

  //* the columns only carry search and filter state
  const columns: ColumnDef<ActivityWithInclude>[] = [
    { accessorKey: 'type', filterFn: multiSelectFilterFn, meta: { title: 'Type', options: ACTIVITY_TYPE_OPTIONS } },
    { accessorKey: 'status', filterFn: multiSelectFilterFn, meta: { title: 'Status', options: TASK_STATUS_OPTIONS } },
    {
      id: ACTIVITY_OVERDUE_FILTER_ID,
      //! an event has a status too, but it is never overdue
      accessorFn: (row) =>
        row.type === 'TASK' &&
        isTaskOverdue({ status: row.status, dueDate: row.calendarEvent.startDate, isAllDay: row.calendarEvent.isAllDay })
          ? 'Yes'
          : 'No',
      filterFn: multiSelectFilterFn,
      meta: { title: 'Overdue', options: ACTIVITY_OVERDUE_OPTIONS }
    },
    { accessorKey: 'priorityCode', filterFn: multiSelectFilterFn, meta: { title: 'Priority', options: priorityOptions } },
    {
      accessorFn: (row) => row.calendarEvent.typeCode,
      accessorKey: 'eventTypeCode',
      filterFn: multiSelectFilterFn,
      meta: { title: 'Event Type', options: eventTypeOptions }
    },
    { accessorKey: 'sortDate', filterFn: dateFilterFn, meta: { title: 'Date' } }
  ]

  const { table, params, isShowDeleted, setIsShowDeleted, resetTable } = useDataTableServer<ActivityWithInclude>({
    columns,
    initialState: DEFAULT_TABLE_INITIAL_STATE,
    getRowId: (row) => row.id
  })

  //* a new search, filter or show deleted starts again from page one
  const activities = useActivitiesPage({
    opportunityCode: opportunity.code,
    globalFilter: params.globalFilter,
    columnFilters: params.columnFilters,
    isShowDeleted
  })

  const selected = useActivityByCode(activityCode, [refreshKey])

  //! fetched by code, the list reloads under the open form
  const editing = useActivityByCode(editCode)

  const restoreAction = useAction(restoreActivityClient)

  const formType: ActivityType | null =
    formParam === ACTIVITY_FORM_ADD.TASK ? 'TASK' : formParam === ACTIVITY_FORM_ADD.EVENT ? 'EVENT' : (editing.data?.type ?? null)

  const globalFilter = table.getState().globalFilter
  const hasSelection = !!activityCode

  //* what the list shows, the pane clears when it changes
  const listKey = JSON.stringify([params.globalFilter, params.columnFilters, isShowDeleted])
  const listKeyRef = useRef(listKey)
  const isLoading = activities.isLoading || selected.isLoading

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString())

    Object.entries(updates).forEach(([key, value]) => {
      if (value === null) next.delete(key)
      else next.set(key, value)
    })

    router.replace(`?${next.toString()}`, { scroll: false })
  }

  const refresh = () => {
    activities.reload()
    setRefreshKey((key) => key + 1)
  }

  const handleSelect = (activity: ActivityWithInclude) => updateParams({ [ACTIVITY_SEARCH_PARAMS.ACTIVITY]: String(activity.code) })

  const handleBack = () => updateParams({ [ACTIVITY_SEARCH_PARAMS.ACTIVITY]: null })

  const handleAdd = (type: ActivityType) =>
    updateParams({ [ACTIVITY_SEARCH_PARAMS.FORM]: type === 'TASK' ? ACTIVITY_FORM_ADD.TASK : ACTIVITY_FORM_ADD.EVENT })

  const handleEdit = (activity: ActivityWithInclude) => updateParams({ [ACTIVITY_SEARCH_PARAMS.FORM]: String(activity.code) })

  //! one url change, two replaces in the same tick drop the first
  const handleCloseForm = (saved?: ActivityWithInclude) => {
    updateParams({
      [ACTIVITY_SEARCH_PARAMS.FORM]: null,
      ...(saved ? { [ACTIVITY_SEARCH_PARAMS.ACTIVITY]: String(saved.code) } : {})
    })
  }

  const handleSaveAndNew = (saved?: ActivityWithInclude) => {
    const type = formType ?? 'TASK'

    updateParams({
      [ACTIVITY_SEARCH_PARAMS.FORM]: type === 'TASK' ? ACTIVITY_FORM_ADD.TASK : ACTIVITY_FORM_ADD.EVENT,
      ...(saved ? { [ACTIVITY_SEARCH_PARAMS.ACTIVITY]: String(saved.code) } : {})
    })
  }

  const handleRefresh = () => {
    resetTable()
    refresh()
  }

  const handleRestore = (activity: ActivityWithInclude) => {
    toast.promise(restoreAction.executeAsync({ code: activity.code }), {
      loading: 'Restoring activity...',
      success: (response) => {
        const result = response?.data

        if (!result) throw { message: 'Failed to restore activity!', unExpectedError: true }

        if (!result.error) {
          refresh()
          return result.message
        }

        throw { message: result.message, expectedError: true }
      },
      error: (err: Error & { expectedError: boolean }) =>
        err?.expectedError ? err.message : 'Something went wrong! Please try again later.'
    })
  }

  //* a search, filter or show deleted change clears the pane, the first load keeps a linked activity
  useEffect(() => {
    if (listKeyRef.current === listKey) return
    listKeyRef.current = listKey

    if (activityCode) updateParams({ [ACTIVITY_SEARCH_PARAMS.ACTIVITY]: null })
  }, [listKey])

  return (
    <div className='@container flex min-h-0 w-full flex-1 flex-col gap-4'>
      {/* //* search, filters and actions share one row to leave room for the pane */}
      <DataTableToolbar className='shrink-0'>
        <DataTableColumnFilterWrapper>
          <DataTableGlobalSearch table={table} isLoading={activities.isLoading} />
          <DataTableColumnFilter column={table.getColumn('type')} title='Type' isLoading={activities.isLoading} />
          <DataTableColumnFilter column={table.getColumn('status')} title='Status' isLoading={activities.isLoading} />
          <DataTableColumnFilter column={table.getColumn(ACTIVITY_OVERDUE_FILTER_ID)} title='Overdue' isLoading={activities.isLoading} />
          <DataTableColumnFilter
            column={table.getColumn('priorityCode')}
            title='Priority'
            isLoading={activities.isLoading || priorities.isLoading}
          />
          <DataTableColumnFilter
            column={table.getColumn('eventTypeCode')}
            title='Event Type'
            isLoading={activities.isLoading || eventTypes.isLoading}
          />
          <DataTableColumnDateFilter column={table.getColumn('sortDate')} title='Date' isLoading={activities.isLoading} />
        </DataTableColumnFilterWrapper>

        <div className='flex shrink-0 items-center justify-end gap-2'>
          {/* //* the visibility note moved from the old header */}
          <TooltipWrapper
            label={
              isSuperUser
                ? 'You see every activity on this opportunity.'
                : 'You see tasks assigned to you, and events you take part in or created.'
            }
          >
            <Button type='button' variant='ghost' size='icon'>
              <Icons.info />
            </Button>
          </TooltipWrapper>

          <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
            <DropdownMenu>
              <TooltipWrapper label='Add'>
                <DropdownMenuTrigger asChild>
                  <Button type='button'>
                    <Icons.plus /> <span className='hidden @min-[900px]:inline'>Add</span>
                  </Button>
                </DropdownMenuTrigger>
              </TooltipWrapper>

              <DropdownMenuContent className='w-auto min-w-32' align='end'>
                <DropdownMenuItem onClick={() => handleAdd('TASK')}>
                  <Icons.task /> Task
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleAdd('EVENT')}>
                  <Icons.event /> Event
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </CanView>

          <DataTableRefreshButton onRefresh={handleRefresh} isLoading={isLoading} />
          <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.RESTORE}>
            <DataTableShowDeletedToggle isShowDeleted={isShowDeleted} onToggle={setIsShowDeleted} isLoading={activities.isLoading} />
          </CanView>
        </div>
      </DataTableToolbar>

      {/* //* one side at a time on a phone, list and pane side by side once there is room */}
      <div className='grid min-h-80 flex-1 grid-cols-1 gap-4 @min-[640px]:grid-cols-[260px_minmax(0,1fr)] @min-[900px]:grid-cols-[340px_minmax(0,1fr)]'>
        <div className={cn('flex min-h-0 flex-col overflow-y-auto p-1', hasSelection && 'hidden @min-[640px]:flex')}>
          {activities.isLoading ? (
            <div className='text-muted-foreground flex h-full min-h-80 items-center justify-center gap-2 py-10 text-sm'>
              <Icons.spinner className='size-4 animate-spin' />
              <h3 className='text-base font-semibold'>Loading...</h3>
            </div>
          ) : activities.items.length === 0 ? (
            <EmptyState title='No activities yet' description='Use Add to log a task or an event.' />
          ) : (
            <>
              {activities.items.map((activity, index) => (
                <ActivityListItem
                  key={activity.id}
                  activity={activity}
                  isSelected={activity.code === activityCode}
                  isLast={index === activities.items.length - 1 && !activities.hasMore}
                  highlight={globalFilter}
                  onSelect={handleSelect}
                  onRestore={handleRestore}
                />
              ))}

              {activities.hasMore && (
                <LoadingButton
                  type='button'
                  variant='outline'
                  className='mt-1 w-full'
                  isLoading={activities.isLoadingMore}
                  onClick={activities.loadMore}
                >
                  Show more
                </LoadingButton>
              )}
            </>
          )}
        </div>

        <div className={cn('flex min-h-0 flex-col overflow-hidden rounded-lg border', !hasSelection && 'hidden @min-[640px]:flex')}>
          <ActivityPane
            activity={activityCode ? selected.data : null}
            isLoading={!!activityCode && selected.isLoading}
            currentUserCode={currentUserCode}
            highlight={globalFilter}
            onEdit={handleEdit}
            onBack={handleBack}
            onChanged={refresh}
          />
        </div>
      </div>

      {/* //* mounted only while open so the picker data is fetched on demand */}
      {isFormOpen && formType && (
        <ActivityForm
          isOpen={isFormOpen}
          opportunity={opportunity}
          type={formType}
          activity={editCode ? editing.data : null}
          currentUserCode={currentUserCode}
          isLoading={!!editCode && editing.isLoading}
          onClose={handleCloseForm}
          onSuccess={refresh}
          onSaveAndNew={handleSaveAndNew}
        />
      )}
    </div>
  )
}
