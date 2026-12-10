'use client'

import { FullCalendarCallbacks, FullCalendarProvider } from '@/contexts/full-calendar'
import { FullCalendarController } from '@/hooks/full-calendar/use-full-calendar-controller'
import { FullCalendarEvent, FullCalendarPermissions, FullCalendarRenderSlots } from '@/types/full-calendar'
import { FullCalendarDnDProvider } from '../providers/full-calendar-dnd-provider'
import { FullCalendarHeader } from './header/full-calendar-header'
import { FullCalendarBody } from './full-calendar-body'
import { FullCalendarSkeleton } from './skeletons/full-calendar-skeleton'
import { EventDetailsDialog } from './dialog/event-details-dialog'

export type FullCalendarProps<TData = unknown> = FullCalendarCallbacks<TData> &
  FullCalendarRenderSlots<TData> & {
    controller: FullCalendarController
    events: FullCalendarEvent<TData>[]
    isLoading?: boolean
    //* true once a fetch has ever come back, an empty month counts
    hasLoaded?: boolean
    //* everything defaults to allowed, the host narrows it from its own ability check
    permissions?: FullCalendarPermissions
    //* the host supplies its own toolbar row, search and filters live there
    toolbar?: React.ReactNode
    //* buttons for the header's right cluster, refresh, show deleted and export go here
    headerActions?: React.ReactNode
    //* the color key row under the header's buttons
    legends?: React.ReactNode
    //* drops the settings dropdown, a calendar with nothing worth tweaking does not need it
    isHideSettings?: boolean
  }

export function FullCalendar<TData = unknown>({
  controller,
  events,
  isLoading = false,
  hasLoaded = false,
  toolbar,
  headerActions,
  legends,
  isHideSettings,
  ...rest
}: FullCalendarProps<TData>) {
  //! only before the very first result, after that the grid stays mounted and a refetch never unmounts it
  if (!hasLoaded) return <FullCalendarSkeleton />

  return (
    <FullCalendarProvider
      controller={controller}
      events={events as FullCalendarEvent[]}
      isLoading={isLoading}
      {...(rest as FullCalendarCallbacks & FullCalendarRenderSlots & { permissions?: FullCalendarPermissions })}
    >
      <FullCalendarDnDProvider>
        {/* //* fills the content container, the body is the only thing that scrolls */}
        <div className='bg-card flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-xl border'>
          <FullCalendarHeader actions={headerActions} legends={legends} isHideSettings={isHideSettings} />
          {toolbar}
          <FullCalendarBody />
        </div>
      </FullCalendarDnDProvider>

      <EventDetailsDialog />
    </FullCalendarProvider>
  )
}
