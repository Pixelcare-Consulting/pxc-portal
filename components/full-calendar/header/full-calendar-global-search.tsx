'use client'

import { ChangeEvent, useEffect, useRef } from 'react'
import { useDebouncedCallback } from 'use-debounce'

import { Icons } from '@/components/icons'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { cn } from '@/lib/utils'

type FullCalendarGlobalSearchProps = {
  delay?: number
  placeholder?: string
  className?: string
}

export function FullCalendarGlobalSearch({ delay = 700, placeholder = 'Search events...', className }: FullCalendarGlobalSearchProps) {
  const { globalFilter, setGlobalFilter } = useFullCalendar()

  const inputRef = useRef<HTMLInputElement>(null)

  const handleSearch = (e: ChangeEvent<HTMLInputElement>) => setGlobalFilter(e.target.value)

  //* one request after the typing stops, not one per keystroke
  const debounceSearch = useDebouncedCallback(handleSearch, delay)

  //* clears the box when the filter is reset from somewhere else
  useEffect(() => {
    if (!globalFilter && inputRef.current) inputRef.current.value = ''
  }, [globalFilter])

  return (
    <InputGroup className={cn('w-full lg:max-w-70', className)}>
      <InputGroupInput ref={inputRef} defaultValue={globalFilter} placeholder={placeholder} onChange={debounceSearch} />

      <InputGroupAddon>
        <Icons.search />
      </InputGroupAddon>
    </InputGroup>
  )
}
