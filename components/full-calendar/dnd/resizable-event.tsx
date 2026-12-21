'use client'

import { addMinutes, differenceInMinutes, format, isAfter, isBefore, parseISO } from 'date-fns'
import { motion } from 'motion/react'
import { Resizable, type ResizeCallback, type ResizeStartCallback } from 're-resizable'
import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/lib/utils'
import { HOUR_HEIGHT_PX } from '@/constants/full-calendar'
import { FullCalendarEvent } from '@/types/full-calendar'
import { useFullCalendar } from '@/hooks/full-calendar/use-full-calendar'
import { useDragAutoScroll, type DragAutoScrollStep } from '@/hooks/full-calendar/use-drag-auto-scroll'

type ResizableEventProps = {
  event: FullCalendarEvent
  children: React.ReactNode
  className?: string
}

const MINUTES_PER_PIXEL = 60 / HOUR_HEIGHT_PX
//* the smallest step the grid can show
const MIN_DURATION = 1
//! the block sits in a p-1 cell, so it draws 8px shorter than the slot its duration maps to
const BLOCK_INSET_PX = 8

function toBlockHeight(durationInMinutes: number) {
  return (durationInMinutes / 60) * HOUR_HEIGHT_PX - BLOCK_INSET_PX
}

//* every height a whole number of 15 minute steps can produce, re-resizable snaps the drag to the nearest
const SNAP_HEIGHTS = Array.from({ length: (24 * 60) / MIN_DURATION }, (_, i) => toBlockHeight((i + 1) * MIN_DURATION))

//* a grab bar that fades in with the block and darkens once the pointer is on the handle itself
const HANDLE_CLASS =
  'before:absolute before:inset-x-1 before:top-1/2 before:h-1 before:-translate-y-1/2 before:rounded-full before:bg-current before:opacity-0 before:transition-opacity group-hover:before:opacity-30 hover:before:opacity-70'

const HANDLE_STYLE: React.CSSProperties = { height: '10px', cursor: 'ns-resize', backgroundColor: 'transparent' }

export function ResizableEvent({ event, children, className }: ResizableEventProps) {
  const { onEventResize, use24HourFormat } = useFullCalendar()

  const resizableRef = useRef<Resizable>(null)

  const [isResizing, setIsResizing] = useState(false)
  const [preview, setPreview] = useState<{ start: string; end: string; x: number; y: number } | null>(null)

  //! re-resizable only changes height, a top drag would grow the block downwards without this shift
  const [offsetY, setOffsetY] = useState(0)

  //! holds the last dragged range, the host is told once on stop instead of on every resize tick
  const pendingRangeRef = useRef<{ start: Date; end: Date } | null>(null)

  const start = useMemo(() => parseISO(event.startDate), [event.startDate])
  const end = useMemo(() => parseISO(event.endDate), [event.endDate])
  const durationInMinutes = useMemo(() => differenceInMinutes(end, start), [start, end])

  const blockHeight = useMemo(() => toBlockHeight(durationInMinutes), [durationInMinutes])

  const resizeBoundaries = useMemo(() => {
    const dayStart = new Date(start)
    dayStart.setHours(0, 0, 0, 0)

    const dayEnd = new Date(start)
    dayEnd.setHours(23, 59, 59, 999)

    return { dayStart, dayEnd }
  }, [start])

  //! how far this drag can go before it runs out of day, the dates were already clamped but the block was not
  //* a bottom drag can reach midnight, a top drag can reach the start of the day, never a full 24 hours either way
  const [maxHeight, setMaxHeight] = useState(() => toBlockHeight(24 * 60))

  //! re-resizable keeps the dragged height in its own state, a cancelled or saved resize has to snap it back
  useEffect(() => {
    resizableRef.current?.updateSize({ width: '100%', height: blockHeight })
  }, [blockHeight])

  const handleResizeStart: ResizeStartCallback = useCallback(
    (_resizeEvent, direction) => {
      const limitInMinutes = direction.includes('top')
        ? differenceInMinutes(end, resizeBoundaries.dayStart)
        : differenceInMinutes(resizeBoundaries.dayEnd, start)

      setMaxHeight(toBlockHeight(limitInMinutes))
      setIsResizing(true)
    },
    [start, end, resizeBoundaries]
  )

  const handleResize: ResizeCallback = useCallback(
    (resizeEvent, direction, _ref, delta) => {
      const isTopEdge = direction.includes('top')

      //* delta is measured from the height the drag started at, reading the dom would lag a frame behind
      const newHeight = blockHeight + delta.height
      const newDuration = Math.max(MIN_DURATION, Math.round((newHeight + BLOCK_INSET_PX) * MINUTES_PER_PIXEL))
      const changeInMinutes = newDuration - durationInMinutes

      let newStart = start
      let newEnd = end

      //! one edge moves per drag, the opposite date is never touched
      if (isTopEdge) newStart = addMinutes(start, -changeInMinutes)
      else newEnd = addMinutes(end, changeInMinutes)

      if (isBefore(newStart, resizeBoundaries.dayStart)) newStart = resizeBoundaries.dayStart
      if (isAfter(newEnd, resizeBoundaries.dayEnd)) newEnd = resizeBoundaries.dayEnd

      //* pins the bottom edge while the top is dragged, the block grows upwards instead
      setOffsetY(isTopEdge ? -delta.height : 0)

      const point = 'touches' in resizeEvent ? resizeEvent.touches[0] : resizeEvent

      setPreview({
        start: format(newStart, use24HourFormat ? 'HH:mm' : 'h:mm a'),
        end: format(newEnd, use24HourFormat ? 'HH:mm' : 'h:mm a'),
        x: point?.clientX ?? 0,
        y: point?.clientY ?? 0
      })

      pendingRangeRef.current = { start: newStart, end: newEnd }
    },
    [start, end, durationInMinutes, blockHeight, resizeBoundaries, use24HourFormat]
  )

  const handleResizeStop: ResizeCallback = useCallback(() => {
    setIsResizing(false)
    setPreview(null)
    setOffsetY(0)

    //! back to the event's own height, the host decides whether the dragged range is ever saved
    resizableRef.current?.updateSize({ width: '100%', height: blockHeight })

    const pending = pendingRangeRef.current
    pendingRangeRef.current = null

    if (pending) onEventResize?.(event, pending.start, pending.end)
  }, [onEventResize, event, blockHeight])

  //! re-resizable froze the cursor's viewport y at drag start and sizes from `clientY - original.y`
  //! an auto scroll moves the block but not the cursor, so that difference stops growing and the block stalls
  //* shifting the frozen y by however far it scrolled puts the two back in step
  const handleAutoScroll = useCallback(({ deltaY, clientX, clientY }: DragAutoScrollStep) => {
    const resizable = resizableRef.current
    if (!resizable?.state.isResizing) return

    resizable.state.original.y -= deltaY

    //! the cursor is parked at the edge, so nothing else would tell re-resizable to recompute
    window.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY, bubbles: true }))
  }, [])

  //* dragging a handle past the frame scrolls the grid instead of stopping at the edge
  useDragAutoScroll(isResizing, handleAutoScroll)

  //! a deleted or locked event is read only, no resize handler means nothing can be saved
  const isResizable = !event.isDeleted && !event.isLocked && !event.isCancelled && !!onEventResize

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.2 }}
      className={cn('group relative', className)}
    >
      <Resizable
        ref={resizableRef}
        size={{ width: '100%', height: blockHeight }}
        minHeight={toBlockHeight(MIN_DURATION)}
        maxHeight={maxHeight}
        snap={{ y: SNAP_HEIGHTS }}
        enable={{
          top: isResizable,
          bottom: isResizable,
          right: false,
          left: false,
          topRight: false,
          bottomRight: false,
          bottomLeft: false,
          topLeft: false
        }}
        handleStyles={{ top: { ...HANDLE_STYLE, top: '-5px' }, bottom: { ...HANDLE_STYLE, bottom: '-5px' } }}
        handleClasses={{ top: HANDLE_CLASS, bottom: HANDLE_CLASS }}
        //* only the shadow animates, transitioning the height would lag a frame behind the pointer
        className={cn('transition-shadow duration-200', isResizing && 'z-50 shadow-lg')}
        //! margin, not transform, a transformed ancestor becomes the containing block for its fixed children
        //! re-resizable's own drag overlay is fixed and would collapse to this box, breaking the auto scroll
        style={offsetY ? { marginTop: `${offsetY}px` } : undefined}
        onResizeStart={handleResizeStart}
        onResize={handleResize}
        onResizeStop={handleResizeStop}
      >
        {children}
      </Resizable>

      {/* //! portaled and fixed, the week grid scroll area clips anything drawn outside the block */}
      {isResizing &&
        preview &&
        createPortal(
          <div
            className='bg-popover text-popover-foreground pointer-events-none fixed z-9999 -translate-x-1/2 -translate-y-full rounded border px-2 py-1 text-xs whitespace-nowrap shadow-lg'
            style={{ left: preview.x, top: preview.y - 12 }}
          >
            {preview.start} - {preview.end}
          </div>,
          document.body
        )}
    </motion.div>
  )
}
