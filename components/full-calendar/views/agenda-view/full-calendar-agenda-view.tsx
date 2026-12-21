import { format, isEqual, parseISO } from 'date-fns'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from '@/components/ui/command'

import { cn, titleCase } from '@/lib/utils'
import { Icons } from '@/components/icons'
import { formatTime, getEventsForMonth, getFirstLetters } from '@/lib/full-calendar'
import { CANCELLED_EVENT_CLASS, getEventBulletClassName, getEventCellClassName } from '@/lib/full-calendar-color'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { EventDetailsTrigger } from '../../dialog/event-details-dialog'
import { FullCalendarEventBullet } from '../month-view/full-calendar-event-bullet'
import EmptyState from '@/components/empty-state'

export function FullCalendarAgendaView() {
  const { events, use24HourFormat, badgeVariant, agendaModeGroupBy, selectedDate, renderSlots } = useFullCalendar()

  const monthEvents = getEventsForMonth(events, selectedDate)

  const agendaEvents = Object.groupBy(monthEvents, (event) => {
    //* an event with no color of its own groups under one bucket
    return agendaModeGroupBy === 'date' ? format(parseISO(event.startDate), 'yyyy-MM-dd') : (event.color ?? 'unset')
  })

  const groupedAndSortedEvents = Object.entries(agendaEvents).sort((a, b) => new Date(a[0]).getTime() - new Date(b[0]).getTime())

  return (
    <Command className='h-full bg-transparent py-4'>
      <CommandList className='max-h-max border-t px-3'>
        {groupedAndSortedEvents.map(([date, groupedEvents]) => (
          <CommandGroup
            key={date}
            heading={
              agendaModeGroupBy === 'date' ? format(parseISO(date), 'EEEE, MMMM d, yyyy') : titleCase(groupedEvents![0].color ?? 'unset')
            }
          >
            {groupedEvents!.map((event) => (
              <CommandItem
                key={event.id}
                className={cn(
                  'mb-2 cursor-pointer rounded-md border p-4',
                  //* one easing for the lift, the shadow and the tint so they land together
                  'transition-[transform,box-shadow,background-color,filter] duration-200 ease-out',
                  'hover:-translate-y-0.5 hover:shadow-md',
                  //! cmdk marks the keyboard highlighted row
                  'data-[selected=true]:ring-ring/40 data-[selected=true]:ring-1',
                  badgeVariant === 'colored'
                    ? getEventCellClassName(event.color, 'hover:brightness-95', event.isDeleted, event.isCancelled)
                    : cn(
                        'hover:bg-accent',
                        event.isCancelled && CANCELLED_EVENT_CLASS,
                        event.isDeleted && 'decoration-destructive line-through decoration-2 opacity-60'
                      )
                )}
              >
                {/* //* one element for the trigger, a custom slot can return anything */}
                <EventDetailsTrigger event={event}>
                  <div className='w-full'>
                    {renderSlots.renderAgendaItem?.(event) ?? (
                      <div className='flex w-full items-center justify-between gap-4'>
                        <div className='flex min-w-0 flex-1 items-center gap-2'>
                          {badgeVariant === 'dot' ? (
                            <FullCalendarEventBullet color={event.color} />
                          ) : (
                            <Avatar>
                              <AvatarImage src='' alt='avatar-image' />
                              <AvatarFallback className={getEventBulletClassName(event.color, 'size-full rounded-full text-sm')}>
                                {getFirstLetters(event.title)}
                              </AvatarFallback>
                            </Avatar>
                          )}

                          {event.isLocked && <Icons.lock aria-label='Locked' className='size-3.5 shrink-0' />}
                          <div className='flex min-w-0 flex-col'>
                            {/* //! on the text, not the row, the row is already a dialog trigger and two radix slots collide */}
                            <TooltipWrapper label={event.title}>
                              <p className={cn('truncate text-sm font-semibold', badgeVariant === 'dot' && 'text-foreground')}>
                                {event.title}
                              </p>
                            </TooltipWrapper>
                            {event.description && (
                              <TooltipWrapper label={event.description} labelClassName='max-w-xs font-normal whitespace-normal'>
                                {/* //* a colored row's own text color, faded, grey is unreadable on a solid fill */}
                                <p
                                  className={cn(
                                    'line-clamp-1 max-w-2xl text-sm text-ellipsis',
                                    badgeVariant === 'colored' ? 'opacity-80' : 'text-muted-foreground'
                                  )}
                                >
                                  {event.description}
                                </p>
                              </TooltipWrapper>
                            )}
                          </div>
                        </div>
                        <div className='flex w-40 items-center justify-center gap-1'>
                          {/* //* grouping by color loses the date from the heading, so the row carries it */}
                          {agendaModeGroupBy === 'color' && <p className='text-sm'>{format(event.startDate, 'MM/dd/yyyy')}</p>}

                          {event.isAllDay ? (
                            <p className='text-sm'>All day</p>
                          ) : agendaModeGroupBy === 'date' ? (
                            <>
                              <p className='text-sm'>{formatTime(event.startDate, use24HourFormat)}</p>
                              {/* //* same start and end shows one time */}
                              {!isEqual(parseISO(event.startDate), parseISO(event.endDate)) && (
                                <>
                                  <span className='text-muted-foreground'>-</span>
                                  <p className='text-sm'>{formatTime(event.endDate, use24HourFormat)}</p>
                                </>
                              )}
                            </>
                          ) : (
                            <>
                              <span className='text-sm'>at</span>
                              <p className='text-sm'>{formatTime(event.startDate, use24HourFormat)}</p>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </EventDetailsTrigger>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}

        <CommandEmpty>
          <EmptyState title='No results found' description='Try adjusting your search or filters.' />
        </CommandEmpty>
      </CommandList>
    </Command>
  )
}
