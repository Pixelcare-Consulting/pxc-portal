'use client'

import { useContext, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { useAction } from 'next-safe-action/hooks'
import { toast } from 'sonner'

import AlertModal from '@/components/alert-modal'
import CalendarEventForm, { type CalendarEventFormHint } from './calendar-event-form'
import CalendarEventDetails from './calendar-event-details'
import { FullCalendar } from '@/components/full-calendar/full-calendar'
import { FullCalendarToolbar } from '@/components/full-calendar/header/full-calendar-toolbar'
import { FullCalendarGlobalSearch } from '@/components/full-calendar/header/full-calendar-global-search'
import { FullCalendarColumnFilter } from '@/components/full-calendar/header/full-calendar-column-filter'
import { FullCalendarFilterWrapper } from '@/components/full-calendar/header/full-calendar-filter-wrapper'
import { FullCalendarLegends } from '@/components/full-calendar/header/full-calendar-legends'
import { FullCalendarRefreshButton } from '@/components/full-calendar/header/full-calendar-refresh-button'
import { FullCalendarShowDeletedToggle } from '@/components/full-calendar/header/full-calendar-show-deleted-toggle'
import { FullCalendarExportButton } from '@/components/full-calendar/header/full-calendar-export-button'
import { FullCalendarShowCancelledToggle } from '@/components/full-calendar/header/full-calendar-show-cancelled-toggle'
import CancelReasonModal from '@/components/cancel-reason-modal'
import type { CancelReasonForm } from '@/schema/common'
import { AbilityContext } from '@/contexts/ability'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { useConfirmAction } from '@/hooks/use-confirm-action'
import { useRefCommons } from '@/hooks/safe-actions/references'
import { useFullCalendarController } from '@/hooks/full-calendar/use-full-calendar-controller'
import { useCalendarEventByCode, useCalendarEventsSvr } from '@/hooks/safe-actions/calendar-event'
import { normalizeAllDayRange, toFullCalendarEvents } from '@/lib/calendar-event'
import { exportToExcel } from '@/lib/xlsx'
import { formatDate } from '@/lib/utils'
import { logger } from '@/lib/logger'
import {
  upsertCalendarEventClient,
  deleteCalendarEventClient,
  restoreCalendarEventClient,
  cancelCalendarEventClient,
  reopenCalendarEventClient,
  CalendarEventWithInclude
} from '@/actions/calendar-event'
import { FullCalendarEvent } from '@/types/full-calendar'

type PendingMove = {
  event: FullCalendarEvent<CalendarEventWithInclude>
  startDate: Date
  endDate: Date
  isAllDay: boolean //! the drop decides this, an all day event dropped on a time slot arrives timed
  kind: 'move' | 'resize' //* drag and resize both move the range, only the wording differs
}

const CALENDAR_UNIQUE_KEY = 'CALENDAR_EVENTS'

export default function CalendarContent() {
  const calendar = useFullCalendarController({ defaultView: 'month' })

  //! the server still guards every action, this only decides what the calendar offers
  const ability = useContext(AbilityContext)

  const permissions = useMemo(
    () => ({
      canCreate: ability.can(PERMISSIONS_ALLOWED_ACTIONS.CREATE, PERMISSIONS_CODES.CALENDAR),
      canEdit: ability.can(PERMISSIONS_ALLOWED_ACTIONS.EDIT, PERMISSIONS_CODES.CALENDAR),
      canDelete: ability.can(PERMISSIONS_ALLOWED_ACTIONS.DELETE, PERMISSIONS_CODES.CALENDAR),
      canRestore: ability.can(PERMISSIONS_ALLOWED_ACTIONS.RESTORE, PERMISSIONS_CODES.CALENDAR),
      canView: ability.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.CALENDAR),
      canCancel: ability.can(PERMISSIONS_ALLOWED_ACTIONS.CANCEL, PERMISSIONS_CODES.CALENDAR),
      canReopen: ability.can(PERMISSIONS_ALLOWED_ACTIONS.REOPEN, PERMISSIONS_CODES.CALENDAR)
    }),
    [ability]
  )

  const canExport = ability.can(PERMISSIONS_ALLOWED_ACTIONS.EXPORT, PERMISSIONS_CODES.CALENDAR)
  const canViewActivity = ability.can(PERMISSIONS_ALLOWED_ACTIONS.VIEW, PERMISSIONS_CODES.ACTIVITIES)

  const { data, isLoading, hasLoaded } = useCalendarEventsSvr(calendar.params, [calendar.refreshKey])

  const events = useMemo(() => toFullCalendarEvents(data), [data])

  //* the type list is reference data, so the filter shows every type, the task type included
  const types = useRefCommons('RefCalendarEventType')
  const typeOptions = useMemo(() => types.data.map((type) => ({ label: type.name, value: type.name })), [types.data])

  //* the legend reads the type's color, an event has none of its own
  const typeLegends = useMemo(() => types.data.map((type) => ({ label: type.name, color: type.color })), [types.data])

  const moveConfirm = useConfirmAction<PendingMove>()
  const deleteConfirm = useConfirmAction<FullCalendarEvent<CalendarEventWithInclude>>()
  const restoreConfirm = useConfirmAction<FullCalendarEvent<CalendarEventWithInclude>>()
  const cancelConfirm = useConfirmAction<FullCalendarEvent<CalendarEventWithInclude>>()
  const reopenConfirm = useConfirmAction<FullCalendarEvent<CalendarEventWithInclude>>()

  const upsertAction = useAction(upsertCalendarEventClient)
  const deleteAction = useAction(deleteCalendarEventClient)
  const restoreAction = useAction(restoreCalendarEventClient)
  const cancelAction = useAction(cancelCalendarEventClient)
  const reopenAction = useAction(reopenCalendarEventClient)

  const { formEventCode, isFormOpen, openForm, closeForm, openEventDetails } = calendar

  //* the clicked slot, the url only says add
  const [createHint, setCreateHint] = useState<CalendarEventFormHint | null>(null)

  //* a reload loses the clicked slot, so it starts on the selected date
  //! memoized, a new hint every render would reset the form
  const formHint = useMemo(() => createHint ?? { startDate: calendar.selectedDate }, [createHint, calendar.selectedDate])

  //! fetched by code, the open form must not follow a calendar refetch
  const formEvent = useCalendarEventByCode(formEventCode, [calendar.refreshKey])
  const editEvent = formEvent.data && formEvent.data.code === formEventCode ? formEvent.data : null

  //! the url can ask for any form, the rights decide if it opens
  const isCreateOpen = permissions.canCreate && isFormOpen && formEventCode === null
  const isEditOpen = permissions.canEdit && !!editEvent && !editEvent.activity && !editEvent.isCancelled
  const isFormAllowed = formEventCode === null ? permissions.canCreate : permissions.canEdit

  //* a form the user may not open drops its param
  useEffect(() => {
    if (isFormOpen && !isFormAllowed) closeForm()
  }, [isFormOpen, isFormAllowed, closeForm])

  //* an activity's or a cancelled event never opens the form, its details open instead
  useEffect(() => {
    if (editEvent?.activity || editEvent?.isCancelled) openEventDetails(editEvent.code)
  }, [editEvent, openEventDetails])

  const openCreate = (hint: CalendarEventFormHint) => {
    setCreateHint(hint)
    openForm('add')
  }

  //! clears the details key in the same write
  const openEdit = (event: FullCalendarEvent<CalendarEventWithInclude>) => openForm(event.id)

  const handleCloseForm = () => {
    closeForm()
    setCreateHint(null)
  }

  //! the drop and resize only preview, nothing is written until the modal is confirmed
  const handleConfirmMove = async () => {
    const pending = moveConfirm.target
    moveConfirm.close()

    if (!pending?.event.data) return

    const row = pending.event.data

    //! normalized here, startOfDay on the server uses the server's time zone and moves the day
    const range = normalizeAllDayRange(pending.startDate, pending.endDate, pending.isAllDay)

    try {
      //! the upsert replaces every field, so the row's participants, lead, link and notes ride along
      const result = await upsertAction.executeAsync({
        code: row.code,
        typeCode: row.typeCode,
        title: row.title,
        description: row.description ?? undefined,
        isAllDay: pending.isAllDay,
        ...range,
        participantCodes: row.participants.map((participant) => participant.userCode),
        leadCode: row.leadCode,
        link: row.link,
        notes: row.notes ?? undefined
      })

      if (result?.data?.error) {
        toast.error(result.data.message)

        //* it changed in another tab, show what it is now
        if (result.data.status === 409) calendar.refetch()
        return
      }

      toast.success(result?.data?.message ?? 'Event updated successfully!')
      calendar.refetch()
    } catch (err) {
      logger.error(err, '[MOVE_CALENDAR_EVENT_ERROR]:')
      toast.error('Something went wrong!')
    }
  }

  const handleConfirmDelete = async () => {
    const target = deleteConfirm.target
    deleteConfirm.close()

    if (!target?.data) return

    try {
      const result = await deleteAction.executeAsync({ code: target.data.code })

      if (result?.data?.error) {
        toast.error(result.data.message)
        return
      }

      toast.success(result?.data?.message ?? 'Event deleted successfully!')
      calendar.refetch()
    } catch (err) {
      logger.error(err, '[DELETE_CALENDAR_EVENT_ERROR]:')
      toast.error('Something went wrong!')
    }
  }

  const handleConfirmRestore = async () => {
    const target = restoreConfirm.target
    restoreConfirm.close()

    if (!target?.data) return

    try {
      const result = await restoreAction.executeAsync({ code: target.data.code })

      if (result?.data?.error) {
        toast.error(result.data.message)
        return
      }

      toast.success(result?.data?.message ?? 'Event restored successfully!')
      calendar.refetch()
    } catch (err) {
      logger.error(err, '[RESTORE_CALENDAR_EVENT_ERROR]:')
      toast.error('Something went wrong!')
    }
  }

  const handleConfirmCancel = async ({ reason }: CancelReasonForm) => {
    if (!cancelConfirm.target?.data) return

    try {
      const result = (await cancelAction.executeAsync({ code: cancelConfirm.target.data.code, reason }))?.data

      if (!result) throw new Error('Failed to cancel the event!')

      //! keep the dialog open on an error so the reason is not lost, unless it changed in another tab
      if (result.error) {
        toast.error(result.message)

        if (result.status === 409) {
          cancelConfirm.close()
          calendar.refetch()
        }

        return
      }

      toast.success(result.message)
      cancelConfirm.close()
      calendar.refetch()
    } catch (err) {
      logger.error(err, '[CANCEL_CALENDAR_EVENT_ERROR]:')
      toast.error('Something went wrong!')
    }
  }

  const handleConfirmReopen = async () => {
    const target = reopenConfirm.target
    reopenConfirm.close()

    if (!target?.data) return

    try {
      const result = await reopenAction.executeAsync({ code: target.data.code })

      if (result?.data?.error) {
        toast.error(result.data.message)
        if (result.data.status === 409) calendar.refetch()
        return
      }

      toast.success(result?.data?.message ?? 'Event reopened successfully!')
      calendar.refetch()
    } catch (err) {
      logger.error(err, '[REOPEN_CALENDAR_EVENT_ERROR]:')
      toast.error('Something went wrong!')
    }
  }

  //! the loaded window only, the calendar never holds more than the dates on screen
  const handleExport = () => {
    exportToExcel({
      fileName: `${CALENDAR_UNIQUE_KEY}-${formatDate(new Date(), 'yyyy-MM-dd-HHmmss')}.xlsx`,
      sheetName: 'EXPORTED_DATA',
      headers: [
        'Title',
        'Type',
        'Start Date',
        'End Date',
        'All Day',
        'Description',
        'Lead',
        'Participants',
        'Link',
        'Notes',
        'Source',
        'Status',
        'Cancel Reason'
      ],
      rows: data.map((row) => [
        row.title,
        row.type?.name ?? '',
        formatDate(row.startDate, row.isAllDay ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm:ss'),
        formatDate(row.endDate, row.isAllDay ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm:ss'),
        row.isAllDay ? 'Yes' : 'No',
        row.description ?? '',
        row.lead?.name ?? '',
        row.participants.map(({ user }) => user.name).join(', '),
        row.link ?? '',
        row.notes ?? '',
        row.activity ? 'Activity' : 'Calendar',
        row.deletedAt ? 'Deleted' : row.isCancelled ? 'Cancelled' : 'Active',
        row.cancelReason ?? ''
      ])
    })
  }

  const pending = moveConfirm.target

  //! an all day event has no clock, 12:00 AM to 11:59 PM says nothing the dates do not
  const rangeFormat = pending?.isAllDay ? 'MMM d, yyyy' : 'MMM d, yyyy h:mm a'
  const rangeText = pending ? `${format(pending.startDate, rangeFormat)} to ${format(pending.endDate, rangeFormat)}` : ''

  return (
    <>
      <FullCalendar<CalendarEventWithInclude>
        controller={calendar}
        events={events}
        isLoading={isLoading}
        isHideSettings
        hasLoaded={hasLoaded}
        permissions={permissions}
        headerActions={
          <>
            <FullCalendarRefreshButton onRefresh={calendar.refetch} isLoading={isLoading} />
            <FullCalendarShowCancelledToggle
              isShowCancelled={calendar.isShowCancelled}
              onToggle={calendar.toggleShowCancelled}
              isLoading={isLoading}
            />
            {permissions.canRestore && (
              <FullCalendarShowDeletedToggle
                isShowDeleted={calendar.isShowDeleted}
                onToggle={calendar.toggleShowDeleted}
                isLoading={isLoading}
              />
            )}
            {canExport && <FullCalendarExportButton onExport={handleExport} />}
          </>
        }
        legends={<FullCalendarLegends items={typeLegends} isLoading={types.isLoading} />}
        toolbar={
          <FullCalendarToolbar>
            <FullCalendarFilterWrapper>
              <FullCalendarGlobalSearch />
              <FullCalendarColumnFilter id='typeName' title='Type' options={typeOptions} isLoading={types.isLoading} />
            </FullCalendarFilterWrapper>
          </FullCalendarToolbar>
        }
        onEventCreate={openCreate}
        onEventSelect={openEdit}
        onEventDrop={(event, startDate, endDate, isAllDay) => moveConfirm.open({ event, startDate, endDate, isAllDay, kind: 'move' })}
        //* a resize never changes what kind of event it is, only how long it runs
        onEventResize={(event, startDate, endDate) => moveConfirm.open({ event, startDate, endDate, isAllDay: !!event.isAllDay, kind: 'resize' })} // prettier-ignore
        onEventDelete={(event) => deleteConfirm.open(event)}
        onEventRestore={(event) => restoreConfirm.open(event)}
        onEventCancel={(event) => cancelConfirm.open(event)}
        onEventReopen={(event) => reopenConfirm.open(event)}
        renderEventDetailsFooter={(event) => <CalendarEventDetails calendarEvent={event.data} canViewActivity={canViewActivity} />}
      />

      {/* //! an edit waits for its row, otherwise it would open as a blank add */}
      <CalendarEventForm
        isOpen={isCreateOpen || isEditOpen}
        hint={isCreateOpen ? formHint : null}
        calendarEvent={editEvent}
        onClose={handleCloseForm}
        onSuccess={calendar.refetch}
        onSaveAndNew={() => openForm('add')}
      />

      <AlertModal
        isOpen={moveConfirm.isOpen}
        title={pending?.kind === 'resize' ? 'Resize this event?' : 'Move this event?'}
        description={`"${pending?.event.title ?? ''}" will be rescheduled to ${rangeText}.`}
        onConfirm={handleConfirmMove}
        onConfirmText='Save'
        onCancel={moveConfirm.close}
      />

      <AlertModal
        isOpen={deleteConfirm.isOpen}
        title='Delete this event?'
        description={`"${deleteConfirm.target?.title ?? ''}" will be removed from the calendar.`}
        onConfirm={handleConfirmDelete}
        onConfirmText='Confirm'
        onCancel={deleteConfirm.close}
      />

      <AlertModal
        isOpen={restoreConfirm.isOpen}
        title='Restore this event?'
        description={`"${restoreConfirm.target?.title ?? ''}" will be brought back to the calendar.`}
        onConfirm={handleConfirmRestore}
        onConfirmText='Confirm'
        onCancel={restoreConfirm.close}
      />

      <CancelReasonModal
        isOpen={cancelConfirm.isOpen}
        title='Cancel this event?'
        description={`Say why "${cancelConfirm.target?.title ?? ''}" is being cancelled.`}
        isExecuting={cancelAction.isExecuting}
        onConfirm={handleConfirmCancel}
        onClose={cancelConfirm.close}
      />

      <AlertModal
        isOpen={reopenConfirm.isOpen}
        title='Reopen this event?'
        description={`"${reopenConfirm.target?.title ?? ''}" will be back on, and its cancel reason cleared.`}
        onConfirm={handleConfirmReopen}
        onConfirmText='Reopen'
        onCancel={reopenConfirm.close}
      />
    </>
  )
}
