import { useEffect, useRef, useState } from 'react'

import { logger } from '@/lib/logger'
import { KanbanBoardParams, KanbanColumnParams } from '@/schema/kanban'
import { KanbanColumn, KanbanPage } from '@/types/kanban'

type KanbanItem = { id: string; code: number; stageCode: string; stageChangedAt: Date | string; updatedAt: Date | string }

type UseKanbanBoardOptions<T extends KanbanItem> = {
  fetchBoard: (params: KanbanBoardParams) => Promise<KanbanColumn<T>[] | undefined>
  fetchColumn: (params: KanbanColumnParams) => Promise<KanbanPage<T> | undefined>
  params: KanbanBoardParams
  isEnabled: boolean
  refreshKey?: number
}

//* board state, first page per stage, then show more per column
export function useKanbanBoard<T extends KanbanItem>({ fetchBoard, fetchColumn, params, isEnabled, refreshKey }: UseKanbanBoardOptions<T>) {
  const [columns, setColumns] = useState<KanbanColumn<T>[]>([])
  //* starts loading when enabled, so the first paint shows the skeleton, not "no stages"
  const [isLoading, setIsLoading] = useState(isEnabled)
  const [loadingStageCode, setLoadingStageCode] = useState<string | null>(null)
  const [refetchKey, setRefetchKey] = useState(0)

  //* bumped per board fetch, an older show more response is dropped
  const requestRef = useRef(0)

  const fetchersRef = useRef({ fetchBoard, fetchColumn })
  fetchersRef.current = { fetchBoard, fetchColumn }

  const paramsRef = useRef(params)
  paramsRef.current = params

  const filtersKey = JSON.stringify(params.columnFilters ?? [])

  const loadMore = async (stageCode: string) => {
    const column = columns.find((col) => col.stage.code === stageCode)
    if (!column?.nextCursor || loadingStageCode) return

    const requestId = requestRef.current
    setLoadingStageCode(stageCode)

    try {
      const page = await fetchersRef.current.fetchColumn({ ...paramsRef.current, stageCode, cursor: column.nextCursor })
      if (!page || requestId !== requestRef.current) return

      setColumns((prev) =>
        prev.map((col) => {
          if (col.stage.code !== stageCode) return col

          //* a card moved in meanwhile may come back, keep the one already shown
          const ids = new Set(col.items.map((item) => item.id))
          return { ...col, items: [...col.items, ...page.items.filter((item) => !ids.has(item.id))], nextCursor: page.nextCursor }
        })
      )
    } catch (err: any) {
      logger.error(err, '[USE_KANBAN_BOARD_LOAD_MORE_ERROR]:')
    } finally {
      if (requestId === requestRef.current) setLoadingStageCode(null)
    }
  }

  //* top of the new column, totals follow, cursors stay as loaded
  //* patch copies what the server also changed on the move, the board doesn't reload
  const moveCard = (code: number, toStageCode: string, patch?: (card: T) => Partial<T>) => {
    setColumns((prev) => {
      const from = prev.find((col) => col.items.some((item) => item.code === code))
      const card = from?.items.find((item) => item.code === code)
      if (!from || !card || from.stage.code === toStageCode) return prev

      const moved = { ...card, ...patch?.(card), stageCode: toStageCode, stageChangedAt: new Date(), updatedAt: new Date() }

      return prev.map((col) => {
        if (col.stage.code === from.stage.code) return { ...col, total: col.total - 1, items: col.items.filter((item) => item.code !== code) }
        if (col.stage.code === toStageCode) return { ...col, total: col.total + 1, items: [moved, ...col.items] }
        return col
      })
    })
  }

  const refetch = () => setRefetchKey((key) => key + 1)

  useEffect(() => {
    if (!isEnabled) return

    const requestId = ++requestRef.current

    const load = async () => {
      setIsLoading(true)
      setLoadingStageCode(null)

      try {
        const board = await fetchersRef.current.fetchBoard(paramsRef.current)
        if (requestId === requestRef.current) setColumns(board ?? [])
      } catch (err: any) {
        logger.error(err, '[USE_KANBAN_BOARD_FETCH_ERROR]:')
      } finally {
        if (requestId === requestRef.current) setIsLoading(false)
      }
    }

    load()
  }, [isEnabled, params.globalFilter, filtersKey, params.isShowDeleted, refreshKey, refetchKey])

  return { columns, isLoading, loadingStageCode, loadMore, moveCard, refetch }
}
