'use client'

import { useMemo, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import LoadingButton from '@/components/forms/button-field'
import { Icons } from '@/components/icons'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { FilterOption } from '@/types/data-table'
import { cn } from '@/lib/utils'

type FullCalendarColumnFilterProps = {
  id: string
  title: string
  options: FilterOption[]
  limit?: number
  isLoading?: boolean
}

//! options come from the caller, not from the loaded rows, a faceted count would only describe the current window
export function FullCalendarColumnFilter({ id, title, options, limit = 3, isLoading }: FullCalendarColumnFilterProps) {
  const { columnFilters, setColumnFilter } = useFullCalendar()

  const [isOpen, setIsOpen] = useState(false)
  //* the picks are staged, nothing refetches until Apply
  const [draft, setDraft] = useState<Set<string>>(new Set())

  const filterValue = useMemo(() => {
    const value = columnFilters.find((filter) => filter.id === id)?.value
    return Array.isArray(value) ? (value as string[]) : []
  }, [columnFilters, id])

  const allValues = options.map((option) => option.value)
  const isAllSelected = allValues.length > 0 && allValues.every((value) => draft.has(value))
  const isFiltered = filterValue.length > 0

  const handleOpenChange = (nextOpen: boolean) => {
    //* opening reseeds the draft from what is actually applied
    if (nextOpen) setDraft(new Set(filterValue))
    setIsOpen(nextOpen)
  }

  const handleToggleValue = (value: string) => {
    setDraft((prev) => {
      const next = new Set(prev)
      if (next.has(value)) next.delete(value)
      else next.add(value)
      return next
    })
  }

  const handleSelectAll = () => {
    if (isAllSelected) setDraft(new Set())
    else setDraft(new Set(allValues))
  }

  const handleApply = () => {
    setColumnFilter(id, Array.from(draft))
    setIsOpen(false)
  }

  const handleClear = () => {
    setColumnFilter(id, [])
    setIsOpen(false)
  }

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <LoadingButton variant='outline' className='flex items-center gap-2' isLoading={isLoading} loadingText='Loading'>
          <span className='font-normal'>{title}</span>

          {isFiltered && (
            <>
              <div className='hidden items-center gap-1 md:flex'>
                {filterValue.length > limit ? (
                  <Badge variant='secondary' className='rounded-sm px-1'>
                    {filterValue.length} selected
                  </Badge>
                ) : (
                  options
                    .filter((option) => filterValue.includes(option.value))
                    .map((option) => (
                      <Badge key={option.value} variant='secondary' className='rounded-sm px-1'>
                        {option.label}
                      </Badge>
                    ))
                )}
              </div>

              <Badge variant='secondary' className='rounded-sm px-1 md:hidden'>
                {filterValue.length}
              </Badge>
            </>
          )}

          <Icons.upDown className='ml-auto h-4 w-4 shrink-0 opacity-50' />
        </LoadingButton>
      </PopoverTrigger>

      <PopoverContent className='w-56 p-0' align='start'>
        <Command>
          <CommandInput placeholder={title} />

          <CommandList>
            <CommandEmpty>No options found.</CommandEmpty>

            <CommandItem onSelect={handleSelectAll} className='border-border mb-1 flex cursor-pointer items-center gap-2 border-b'>
              <div
                className={cn(
                  'flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-neutral-500',
                  isAllSelected || draft.size > 0 ? 'bg-primary text-primary-foreground' : 'opacity-50'
                )}
              >
                {isAllSelected ? <Icons.check className='h-3 w-3' /> : draft.size > 0 ? <Icons.minus className='h-3 w-3' /> : null}
              </div>
              <span>Select All</span>
            </CommandItem>

            <CommandGroup>
              {options.map((option) => {
                const isSelected = draft.has(option.value)

                return (
                  <CommandItem
                    key={option.value}
                    title={option.label}
                    onSelect={() => handleToggleValue(option.value)}
                    className='flex cursor-pointer items-center gap-2'
                    data-hide-check-icon
                  >
                    <div
                      className={cn(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-neutral-500',
                        isSelected ? 'bg-primary text-primary-foreground' : 'opacity-50'
                      )}
                    >
                      {isSelected && <Icons.check className='h-3 w-3' />}
                    </div>

                    <span className='truncate'>{option.label}</span>
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>

        <Separator />

        {/* //* footer actions */}
        <div className='flex items-center gap-2 border-t p-2'>
          {isFiltered && (
            <Button variant='ghost' size='sm' className='text-muted-foreground h-7 px-2 text-xs' onClick={handleClear}>
              <Icons.x className='mr-1 h-3 w-3' />
              Clear
            </Button>
          )}

          <Button size='sm' className='ml-auto h-7 px-3 text-xs' onClick={handleApply}>
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
