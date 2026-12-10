import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'

export function FullCalendarSettings() {
  const { badgeVariant, setBadgeVariant, use24HourFormat, toggleTimeFormat, agendaModeGroupBy, setAgendaModeGroupBy } = useFullCalendar()

  const isDotVariant = badgeVariant === 'dot'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant='outline' size='icon'>
          <Icons.settings />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className='w-56' side='right' align='start'>
        <DropdownMenuLabel>Calendar settings</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
            Use dot badge
            <DropdownMenuShortcut>
              <Switch
                icon={isDotVariant ? <Icons.dot className='h-4 w-4' /> : <Icons.palette className='h-4 w-4' />}
                checked={isDotVariant}
                onCheckedChange={(checked) => setBadgeVariant(checked ? 'dot' : 'colored')}
              />
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
            Use 24 hour format
            <DropdownMenuShortcut>
              <Switch
                icon={
                  use24HourFormat ? (
                    <svg
                      xmlns='http://www.w3.org/2000/svg'
                      width={24}
                      height={24}
                      viewBox='0 0 24 24'
                      fill='none'
                      stroke='currentColor'
                      strokeWidth={2}
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      className='icon icon-tabler icons-tabler-outline icon-tabler-clock-24'
                    >
                      <title>24 Hour Format</title>
                      <path stroke='none' d='M0 0h24v24H0z' fill='none' />
                      <path d='M3 12a9 9 0 0 0 5.998 8.485m12.002 -8.485a9 9 0 1 0 -18 0' />
                      <path d='M12 7v5' />
                      <path d='M12 15h2a1 1 0 0 1 1 1v1a1 1 0 0 1 -1 1h-1a1 1 0 0 0 -1 1v1a1 1 0 0 0 1 1h2' />
                      <path d='M18 15v2a1 1 0 0 0 1 1h1' />
                      <path d='M21 15v6' />
                    </svg>
                  ) : (
                    <svg
                      xmlns='http://www.w3.org/2000/svg'
                      width={24}
                      height={24}
                      viewBox='0 0 24 24'
                      fill='none'
                      stroke='currentColor'
                      strokeWidth={2}
                      strokeLinecap='round'
                      strokeLinejoin='round'
                      className='icon icon-tabler icons-tabler-outline icon-tabler-clock-12'
                    >
                      <title>12 Hour Format</title>
                      <path stroke='none' d='M0 0h24v24H0z' fill='none' />
                      <path d='M3 12a9 9 0 0 0 9 9m9 -9a9 9 0 1 0 -18 0' />
                      <path d='M12 7v5l.5 .5' />
                      <path d='M18 15h2a1 1 0 0 1 1 1v1a1 1 0 0 1 -1 1h-1a1 1 0 0 0 -1 1v1a1 1 0 0 0 1 1h2' />
                      <path d='M15 21v-6' />
                    </svg>
                  )
                }
                checked={use24HourFormat}
                onCheckedChange={toggleTimeFormat}
              />
            </DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Agenda view group by</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={agendaModeGroupBy} onValueChange={(value) => setAgendaModeGroupBy(value as 'date' | 'color')}>
            <DropdownMenuRadioItem value='date'>Date</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value='color'>Color</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
