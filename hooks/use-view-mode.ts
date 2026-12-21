import { useState } from 'react'
import { useSearchParams } from 'next/navigation'

import { DataTableViewMode } from '@/types/data-table'

//* view mode kept in `?view=`, an unknown value falls back
export function useViewMode(modes: DataTableViewMode[], fallback: DataTableViewMode) {
  const searchParams = useSearchParams()

  const [viewMode, setViewModeState] = useState<DataTableViewMode>(() => {
    const value = searchParams.get('view') as DataTableViewMode | null
    return value && modes.includes(value) ? value : fallback
  })

  //* update the url only, router.replace refetches the whole page from the server
  const setViewMode = (mode: DataTableViewMode) => {
    setViewModeState(mode)

    const params = new URLSearchParams(window.location.search)
    params.set('view', mode)
    window.history.replaceState(null, '', `?${params.toString()}`)
  }

  return [viewMode, setViewMode] as const
}
