import { getEventBlockStyle, type FullCalendarEventLayout } from '@/lib/full-calendar'
import { FullCalendarEventBlock } from './full-calendar-event-block'

type FullCalendarRenderGroupedEventsProps = {
  layouts: FullCalendarEventLayout[]
  day: Date
}

export function FullCalendarRenderGroupedEvents({ layouts, day }: FullCalendarRenderGroupedEventsProps) {
  return layouts.map(({ event, column, columnCount }) => (
    <div
      key={event.id}
      //! important, the style prop sets the resting z-index and only important beats an inline one
      //* raised on hover and on keyboard focus, a cascaded event stays partly covered until then
      className='absolute p-1 focus-within:z-30! hover:z-30!'
      style={getEventBlockStyle(event, day, column, columnCount)}
    >
      <FullCalendarEventBlock event={event} />
    </div>
  ))
}
