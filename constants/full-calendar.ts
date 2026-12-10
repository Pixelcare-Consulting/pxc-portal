import type { Day } from 'date-fns'

export const HOUR_HEIGHT_PX = 96

//! where week and day park their scroll on open, a fixed hour so nobody lands on midnight
export const DEFAULT_START_HOUR = 8

//! a year view day cell is about 22px wide and a dot takes 8px, so three is the most that fits
//* past this many the dots collapse to one plus a counter
export const MAX_YEAR_VIEW_DOTS = 3

//* an all day event dropped on a time slot stops being all day and takes this length
export const DEFAULT_TIMED_DURATION_MINUTES = 60

//* how close to the edge of the scroller a drag has to get before it starts scrolling
export const AUTO_SCROLL_EDGE_PX = 60

//* the fastest it scrolls per frame, right at the edge
export const AUTO_SCROLL_MAX_SPEED_PX = 18
export const CALENDAR_DATE_FORMAT = 'MMM d, yyyy'

//* order drives the default tab order, widest range first
export const CALENDAR_VIEW_MODES = ['year', 'month', 'week', 'day', 'agenda'] as const
export const CALENDAR_BADGE_VARIANTS = ['dot', 'colored'] as const
export const CALENDAR_AGENDA_GROUP_BY = ['date', 'color'] as const

//* every calendar setting lives in the url, so a refresh or a shared link keeps the same view
export const CALENDAR_SEARCH_PARAMS = {
  VIEW: 'view',
  BADGE: 'badge',
  TIME_FORMAT: 'hour24',
  GROUP_BY: 'groupBy',
  DATE: 'date',
  EVENT: 'event',
  UPDATE: 'update'
} as const

//* how the selected date is written to the url
export const CALENDAR_URL_DATE_FORMAT = 'MM-dd-yyyy'

//! past this many at once, equal columns get too thin to read, so they cascade instead
export const MAX_SIDE_BY_SIDE_EVENTS = 3

//* how far each cascaded event sits from the one behind it, as a share of the column
export const CASCADE_OFFSET_PERCENT = 14

//* the cascaded event keeps at least this much width, so its title still has room
export const CASCADE_MIN_WIDTH_PERCENT = 45

//! every element that stands for one day carries this, an edge resize hit tests the pointer against it
export const CALENDAR_DATE_ATTRIBUTE = 'data-calendar-date'

//! the one place the week start is set, every startOfWeek, endOfWeek and isSameWeek reads it
//* 0 sunday, 1 monday
export const WEEK_STARTS_ON: Day = 0

const WEEK_DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEK_DAY_SHORT_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

//* rotated so the headers line up with the grid
export const WEEK_DAYS = [...WEEK_DAY_LABELS.slice(WEEK_STARTS_ON), ...WEEK_DAY_LABELS.slice(0, WEEK_STARTS_ON)]
export const WEEK_DAYS_SHORT = [...WEEK_DAY_SHORT_LABELS.slice(WEEK_STARTS_ON), ...WEEK_DAY_SHORT_LABELS.slice(0, WEEK_STARTS_ON)]
