'use client'

import { useMemo, useState } from 'react'

import { Icons } from '@/components/icons'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import ReadOnlyFieldHeader from '@/components/read-only-field-header'
import { Separator } from '@/components/ui/separator'
import { REF_MENU_GROUPS } from '@/constants/references'
import { useRefCounts } from '@/hooks/safe-actions/references'
import { ReferenceCard } from '../references/_components/ref-card'

export default function SettingsReferences() {
  const [search, setSearch] = useState('')

  const { data: counts, isLoading: isCountsLoading } = useRefCounts()

  const filteredGroups = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    if (!keyword) return REF_MENU_GROUPS

    //* a group whose own title matches keeps its whole set
    return REF_MENU_GROUPS.map((group) => {
      if (group.title.toLowerCase().includes(keyword)) return group

      const menu = group.menu.filter((item) => `${item.title} ${item.description ?? ''}`.toLowerCase().includes(keyword))

      return { ...group, menu }
    }).filter((group) => group.menu.length > 0)
  }, [search])

  return (
    <div className='flex flex-col gap-6'>
      {/* //! same sticky offsets as the section header, so it sits flush in the card */}
      <div className='bg-card sticky top-0 z-10 -mx-8 -mt-8 px-8 pt-8'>
        <ReadOnlyFieldHeader
          title='References'
          description='Standard values used across the system. Select a reference to manage its entries'
          actions={
            <InputGroup className='w-full sm:w-70'>
              <InputGroupInput
                value={search}
                placeholder='Search references...'
                aria-label='Search references'
                onChange={(e) => setSearch(e.target.value)}
              />

              <InputGroupAddon>
                <Icons.search />
              </InputGroupAddon>

              {search && (
                <InputGroupAddon align='inline-end'>
                  <InputGroupButton size='icon-xs' aria-label='Clear search' onClick={() => setSearch('')}>
                    <Icons.x />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          }
        />
        <Separator className='mt-4' />
      </div>

      {filteredGroups.length === 0 ? (
        <div className='text-muted-foreground flex flex-col items-center justify-center gap-2 py-16 text-center'>
          <Icons.searchX className='size-8' />
          <p className='text-sm'>
            No references match <span className='text-foreground font-medium'>&quot;{search.trim()}&quot;</span>
          </p>
        </div>
      ) : (
        filteredGroups.map((group) => (
          <section key={group.title} className='flex w-full flex-col gap-3'>
            <div className='flex flex-col gap-0.5'>
              <h2 className='text-base font-semibold tracking-tight'>{group.title}</h2>
              {group.description && <p className='text-muted-foreground text-sm'>{group.description}</p>}
            </div>

            <div className='grid w-full content-start gap-5 p-1 sm:grid-cols-2 xl:grid-cols-3'>
              {group.menu.map((item) => (
                <ReferenceCard
                  key={item.url}
                  title={item.title}
                  description={item.description}
                  url={item.url}
                  count={counts[item.url] ?? 0}
                  isLoading={isCountsLoading}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  )
}
