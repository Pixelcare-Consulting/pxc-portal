'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { DragDropProvider, PointerSensor } from '@dnd-kit/react'
import { AutoScroller, Feedback } from '@dnd-kit/dom'
import { useSortable } from '@dnd-kit/react/sortable'
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual'

import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Icons } from '@/components/icons'
import { cn } from '@/lib/utils'
import { moveEntry } from '@/lib/references'
import { RefOrderEntry } from '@/types/references'

//! fixed height, row math depends on it
const ROW_HEIGHT = 44

//* edge zone that scrolls the list
const SCROLL_EDGE = 40
const MAX_SCROLL_STEP = 24

type DragHandlers = React.ComponentProps<typeof DragDropProvider>

type RefReorderListProps = {
  entries: RefOrderEntry[]
  isDisabled: boolean
  onChange: (entries: RefOrderEntry[]) => void
  onMovingChange: (isMoving: boolean) => void
}

//* a virtual list that reorders by drag or by keyboard
export default function RefReorderList({ entries, isDisabled, onChange, onMovingChange }: RefReorderListProps) {
  const parentRef = useRef<HTMLElement | null>(null)

  //* the viewport scrolls, not the ScrollArea itself
  const setScrollArea = useCallback((node: HTMLDivElement | null) => {
    parentRef.current = node?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null
  }, [])

  //* the order before the current move, put back on cancel
  const startEntriesRef = useRef<RefOrderEntry[]>(entries)

  //* latest order for drag handlers
  const entriesRef = useRef(entries)
  entriesRef.current = entries

  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  //* drag state in refs, no re-render per move
  const dragCodeRef = useRef<string | null>(null)
  const pointerYRef = useRef(0)
  const grabOffsetRef = useRef(0)
  const ghostTopRef = useRef(0)
  const ghostRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<number | null>(null)

  const [movingCode, setMovingCode] = useState<string | null>(null)
  const [isKeyboardMove, setIsKeyboardMove] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const movingIndex = movingCode ? entries.findIndex((entry) => entry.code === movingCode) : -1
  const isPointerDrag = movingIndex !== -1 && !isKeyboardMove

  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 5,
    getItemKey: (index) => entries[index].code,
    //! keep the moving row mounted, or its drag dies
    rangeExtractor: (range) => {
      const indexes = defaultRangeExtractor(range)
      if (movingIndex === -1 || indexes.includes(movingIndex)) return indexes
      return [...indexes, movingIndex].sort((a, b) => a - b)
    }
  })

  const startMove = (code: string, isKeyboard: boolean) => {
    startEntriesRef.current = entriesRef.current
    setMovingCode(code)
    setIsKeyboardMove(isKeyboard)
    onMovingChange(true)
  }

  const endMove = () => {
    setMovingCode(null)
    setIsKeyboardMove(false)
    onMovingChange(false)
  }

  const cancelMove = () => {
    const code = movingCode

    onChange(startEntriesRef.current)
    setAnnouncement('Move cancelled')

    //! scroll back and refocus, the old place may be unmounted
    if (isKeyboardMove && code) {
      virtualizer.scrollToIndex(startEntriesRef.current.findIndex((entry) => entry.code === code))
      requestAnimationFrame(() => requestAnimationFrame(() => parentRef.current?.querySelector<HTMLElement>(`[data-code="${CSS.escape(code)}"]`)?.focus()))
    }

    endMove()
  }

  //! height only, sideways drift still moves it
  const placeAtPointer = (shouldScroll: boolean) => {
    const list = parentRef.current
    const code = dragCodeRef.current

    if (!list || !code) return

    const rect = list.getBoundingClientRect()
    const y = pointerYRef.current

    //* scroll near the top or bottom
    if (shouldScroll && y < rect.top + SCROLL_EDGE) {
      list.scrollTop -= Math.min(MAX_SCROLL_STEP, Math.ceil((rect.top + SCROLL_EDGE - y) / 3))
    } else if (shouldScroll && y > rect.bottom - SCROLL_EDGE) {
      list.scrollTop += Math.min(MAX_SCROLL_STEP, Math.ceil((y - rect.bottom + SCROLL_EDGE) / 3))
    }

    const current = entriesRef.current
    const maxTop = (current.length - 1) * ROW_HEIGHT
    const ghostTop = Math.min(maxTop, Math.max(0, y - rect.top + list.scrollTop - grabOffsetRef.current))

    //* copy glides, rows swap at half a row
    ghostTopRef.current = ghostTop
    if (ghostRef.current) ghostRef.current.style.transform = `translateY(${ghostTop}px)`

    const to = Math.round(ghostTop / ROW_HEIGHT)
    const from = current.findIndex((entry) => entry.code === code)

    if (from !== -1 && from !== to) onChangeRef.current(moveEntry(current, from, to))
  }

  const followPointer = () => {
    placeAtPointer(true)
    frameRef.current = requestAnimationFrame(followPointer)
  }

  const stopFollowing = () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = null
    dragCodeRef.current = null
  }

  const handleDragStart: DragHandlers['onDragStart'] = (event) => {
    const { source, position } = event.operation
    const list = parentRef.current
    if (!source || !list) return

    const code = String(source.id)
    const index = entriesRef.current.findIndex((entry) => entry.code === code)
    const rowTop = index * ROW_HEIGHT

    //* keep the grab point under the pointer
    grabOffsetRef.current = position.current.y - list.getBoundingClientRect().top + list.scrollTop - rowTop
    ghostTopRef.current = rowTop
    pointerYRef.current = position.current.y
    dragCodeRef.current = code

    startMove(code, false)
    frameRef.current = requestAnimationFrame(followPointer)
  }

  const handleDragMove: DragHandlers['onDragMove'] = (event) => {
    pointerYRef.current = event.operation.position.current.y
  }

  const handleDragEnd: DragHandlers['onDragEnd'] = (event) => {
    //* place once more, a fast drop beats the frame
    if (!event.canceled) {
      pointerYRef.current = event.operation.position.current.y
      placeAtPointer(false)
    }

    stopFollowing()

    if (event.canceled) {
      cancelMove()
      return
    }

    endMove()
  }

  const handleKeyDown = (event: React.KeyboardEvent, entry: RefOrderEntry, index: number) => {
    if (isDisabled) return

    const isPickedUp = isKeyboardMove && movingCode === entry.code

    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()

      if (isPickedUp) {
        setAnnouncement(`${entry.name} dropped`)
        endMove()
        return
      }

      startMove(entry.code, true)
      setAnnouncement(`${entry.name} picked up`)
      return
    }

    if (!isPickedUp) return

    if (event.key === 'Escape') {
      event.preventDefault()
      cancelMove()
      return
    }

    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return

    event.preventDefault()

    const to = event.key === 'ArrowUp' ? index - 1 : index + 1
    if (to < 0 || to >= entries.length) return

    onChange(moveEntry(entries, index, to))
    virtualizer.scrollToIndex(to)
    setAnnouncement(`${entry.name}, position ${to + 1} of ${entries.length}`)
  }

  //* leaving the grip drops the entry where it is
  const handleBlur = (entry: RefOrderEntry) => {
    if (!isKeyboardMove || movingCode !== entry.code) return

    setAnnouncement(`${entry.name} dropped`)
    endMove()
  }

  //* a dialog closed mid drag leaves no loop running
  useEffect(() => stopFollowing, [])

  return (
    <DragDropProvider
      sensors={[PointerSensor]}
      //* our loop scrolls, keep dnd-kit packages on one version
      plugins={(defaults) => defaults.filter((plugin) => plugin !== AutoScroller)}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
    >
      <ScrollArea ref={setScrollArea} className='rounded-md border' viewPortClassName='max-h-[60vh] [&>div]:block!' type='auto'>
        <div className='relative w-full' style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((virtualRow) => {
            const entry = entries[virtualRow.index]
            const isMoving = movingCode === entry.code

            return (
              //* top transition slides rows aside
              <div
                key={virtualRow.key}
                className='absolute left-0 w-full transition-[top] duration-150 ease-out'
                style={{ top: virtualRow.start, height: ROW_HEIGHT }}
              >
                <RefReorderRow
                  entry={entry}
                  index={virtualRow.index}
                  isDisabled={isDisabled}
                  isMoving={isMoving && isKeyboardMove}
                  isPlaceholder={isMoving && isPointerDrag}
                  onKeyDown={(event) => handleKeyDown(event, entry, virtualRow.index)}
                  onBlur={() => handleBlur(entry)}
                />
              </div>
            )
          })}

          {isPointerDrag && (
            <div
              ref={ghostRef}
              aria-hidden
              className='bg-card ring-primary pointer-events-none absolute top-0 left-0 z-20 flex w-full cursor-grabbing items-center gap-3 rounded-md pr-4 pl-2 text-sm shadow-lg ring-2 will-change-transform'
              style={{ height: ROW_HEIGHT, transform: `translateY(${ghostTopRef.current}px)` }}
            >
              <Icons.gripVertical className='text-foreground size-6 shrink-0 p-1' />
              <span className='text-muted-foreground w-8 shrink-0 text-right tabular-nums'>{movingIndex + 1}</span>
              <span className='min-w-0 flex-1 truncate'>{entries[movingIndex].name}</span>
              {!entries[movingIndex].isActive && (
                <Badge variant='outline' className='shrink-0'>
                  Inactive
                </Badge>
              )}
            </div>
          )}
        </div>
      </ScrollArea>

      <p aria-live='polite' className='sr-only'>
        {announcement}
      </p>
    </DragDropProvider>
  )
}

type RefReorderRowProps = {
  entry: RefOrderEntry
  index: number
  isDisabled: boolean
  isMoving: boolean
  isPlaceholder: boolean
  onKeyDown: (event: React.KeyboardEvent) => void
  onBlur: () => void
}

function RefReorderRow({ entry, index, isDisabled, isMoving, isPlaceholder, onKeyDown, onBlur }: RefReorderRowProps) {
  //! no library copy, it leaves the dialog
  const { ref, handleRef } = useSortable({
    id: entry.code,
    index,
    disabled: isDisabled,
    transition: null,
    plugins: [Feedback.configure({ feedback: 'none' })]
  })

  return (
    <div
      ref={ref}
      className={cn(
        'bg-card flex h-full items-center gap-3 border-b pr-4 pl-2 text-sm transition-colors',
        isMoving && 'bg-primary/10 ring-primary relative z-10 ring-2 ring-inset',
        //* the gap the dragged entry drops into
        isPlaceholder && 'bg-primary/5 *:invisible'
      )}
    >
      <button
        ref={handleRef}
        type='button'
        aria-label={`Move ${entry.name}`}
        data-code={entry.code}
        disabled={isDisabled}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        className='text-muted-foreground hover:text-foreground focus-visible:ring-ring shrink-0 cursor-grab rounded p-1 outline-none focus-visible:ring-2 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50'
      >
        <Icons.gripVertical className='size-4' />
      </button>

      <span className='text-muted-foreground w-8 shrink-0 text-right tabular-nums'>{index + 1}</span>

      <span className='min-w-0 flex-1 truncate'>{entry.name}</span>

      {!entry.isActive && (
        <Badge variant='outline' className='shrink-0'>
          Inactive
        </Badge>
      )}
    </div>
  )
}
