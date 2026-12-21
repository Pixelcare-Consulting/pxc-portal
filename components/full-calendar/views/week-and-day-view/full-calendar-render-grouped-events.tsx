import { getLaneStyle, type FullCalendarDayLayout } from '@/lib/full-calendar'
import { EventListDialog } from '../../dialog/events-list-dialog'
import { FullCalendarEventBlock } from './full-calendar-event-block'

type FullCalendarRenderGroupedEventsProps = FullCalendarDayLayout & {
  day: Date
}

export function FullCalendarRenderGroupedEvents({ layouts, overflows, day }: FullCalendarRenderGroupedEventsProps) {
  return (
    <>
      {layouts.map(({ event, column, columnCount }) => (
        <div
          key={event.id}
          //* raised on hover and on keyboard focus, a short block's text can spill past its slot
          className='absolute p-1 focus-within:z-30 hover:z-30'
          style={getLaneStyle(event.startDate, day, column, columnCount)}
        >
          <FullCalendarEventBlock event={event} />
        </div>
      ))}

      {overflows.map(({ events, hiddenCount, startDate, column, columnCount }) => (
        <div key={`overflow-${events[0].id}`} className='@container absolute p-1' style={getLaneStyle(startDate, day, column, columnCount)}>
          <EventListDialog date={day} events={events}>
            <button
              type='button'
              aria-label={`${hiddenCount} more events`}
              className='bg-card hover:bg-accent text-muted-foreground w-full truncate rounded-md border px-1 py-1 text-xs font-semibold shadow-sm transition-colors'
            >
              +{hiddenCount}
              <span className='hidden @min-[5rem]:inline'> more</span>
            </button>
          </EventListDialog>
        </div>
      ))}
    </>
  )
}
