'use client'

import type React from 'react'
import { createContext } from 'react'

import { FullCalendarController } from '@/hooks/full-calendar/use-full-calendar-controller'
import { FullCalendarEvent, FullCalendarPermissions, FullCalendarRenderSlots } from '@/types/full-calendar'

//* what the calendar reports back, the host owns the data and decides what each one means
export type FullCalendarCallbacks<TData = unknown> = {
  onEventCreate?: (hint: { startDate: Date; startTime?: { hour: number; minute: number } }) => void
  //* the host opens this one for editing, the details dialog fires it from its Edit button
  onEventSelect?: (event: FullCalendarEvent<TData>) => void
  onEventDrop?: (event: FullCalendarEvent<TData>, newStartDate: Date, newEndDate: Date, isAllDay: boolean) => void
  onEventResize?: (event: FullCalendarEvent<TData>, newStartDate: Date, newEndDate: Date) => void
  onEventDelete?: (event: FullCalendarEvent<TData>) => void
  //* only ever fired for a soft deleted event, it brings the row back
  onEventRestore?: (event: FullCalendarEvent<TData>) => void
  //* only fired for an unlocked event, cancel for a live one and reopen for a cancelled one
  onEventCancel?: (event: FullCalendarEvent<TData>) => void
  onEventReopen?: (event: FullCalendarEvent<TData>) => void
}

//* the controller is spread in, so every view keeps reading view, selectedDate and the settings straight off context
export type FullCalendarContextValue = FullCalendarController &
  FullCalendarCallbacks & {
    events: FullCalendarEvent[]
    isLoading: boolean
    renderSlots: FullCalendarRenderSlots
    permissions: Required<FullCalendarPermissions>
  }

export type FullCalendarProviderProps = FullCalendarCallbacks &
  FullCalendarRenderSlots & {
    children: React.ReactNode
    controller: FullCalendarController
    events: FullCalendarEvent[]
    isLoading?: boolean
    permissions?: FullCalendarPermissions
  }

export const FullCalendarContext = createContext({} as FullCalendarContextValue)

export function FullCalendarProvider({
  children,
  controller,
  events,
  isLoading = false,
  permissions,
  renderEventBadge,
  renderEventBlock,
  renderAgendaItem,
  renderEventDetails,
  renderEventDetailsFooter,
  onEventCreate,
  onEventSelect,
  onEventDrop,
  onEventResize,
  onEventDelete,
  onEventRestore,
  onEventCancel,
  onEventReopen
}: FullCalendarProviderProps) {
  const {
    canCreate = true,
    canEdit = true,
    canDelete = true,
    canRestore = true,
    canView = true,
    canCancel = true,
    canReopen = true
  } = permissions ?? {}

  //! no local copy of `events`, a useState copy would ignore every refetch after the first
  const value: FullCalendarContextValue = {
    ...controller,
    events,
    isLoading,
    permissions: { canCreate, canEdit, canDelete, canRestore, canView, canCancel, canReopen },
    renderSlots: { renderEventBadge, renderEventBlock, renderAgendaItem, renderEventDetails, renderEventDetailsFooter },
    //! the callback is the switch, every view already hides its own affordance when one is missing
    onEventCreate: canCreate ? onEventCreate : undefined,
    //! canEdit, not canView, it opens the edit form and canView only decides if details can open at all
    onEventSelect: canEdit ? onEventSelect : undefined,
    onEventDrop: canEdit ? onEventDrop : undefined,
    onEventResize: canEdit ? onEventResize : undefined,
    onEventDelete: canDelete ? onEventDelete : undefined,
    onEventRestore: canRestore ? onEventRestore : undefined,
    onEventCancel: canCancel ? onEventCancel : undefined,
    onEventReopen: canReopen ? onEventReopen : undefined
  }

  return <FullCalendarContext.Provider value={value}>{children}</FullCalendarContext.Provider>
}
