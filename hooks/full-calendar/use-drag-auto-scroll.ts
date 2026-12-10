'use client'

import { useEffect } from 'react'

import { AUTO_SCROLL_EDGE_PX, AUTO_SCROLL_MAX_SPEED_PX } from '@/constants/full-calendar'

//* creeps near the threshold and runs at full speed right at the edge
function toSpeed(gap: number, edge: number) {
  if (edge <= 0) return 0

  const ratio = Math.min(Math.max(1 - gap / edge, 0), 1)
  return Math.ceil(ratio * AUTO_SCROLL_MAX_SPEED_PX)
}

//! a radix viewport reports overflow hidden until its scrollbar mounts, but scrollTop still moves it
const RADIX_VIEWPORT_SELECTOR = '[data-radix-scroll-area-viewport]'

//! by scrollability, not by class, the radix viewport is one of these but so is anything else that scrolls
function isScrollable(element: HTMLElement) {
  if (element.scrollHeight <= element.clientHeight + 1) return false
  if (element.matches(RADIX_VIEWPORT_SELECTOR)) return true

  const overflowY = getComputedStyle(element).overflowY
  return overflowY === 'auto' || overflowY === 'scroll'
}

//* nearest scrolling ancestor of whatever sits under the pointer
function findScroller(element: Element | null): HTMLElement | null {
  let current = element as HTMLElement | null

  while (current && current !== document.body) {
    if (isScrollable(current)) return current
    current = current.parentElement
  }

  return null
}

function canScroll(element: HTMLElement, speed: number) {
  if (speed < 0) return element.scrollTop > 0
  return element.scrollTop + element.clientHeight < element.scrollHeight - 1
}

//* what actually moved and where the pointer was, the caller may need to correct for it
export type DragAutoScrollStep = { deltaY: number; clientX: number; clientY: number }

//! the browser scrolls the page during a drag but never an inner scroller, so the grid needs its own
export function useDragAutoScroll(isActive: boolean, onScroll?: (step: DragAutoScrollStep) => void) {
  useEffect(() => {
    if (!isActive) return

    let target: HTMLElement | null = null
    let speed = 0
    let frame = 0
    let pointerX = 0
    let pointerY = 0

    const step = () => {
      if (speed !== 0 && target) {
        //* measured, not requested, a scroller near its end moves less than the speed asked for
        const before = target.scrollTop
        target.scrollTop += speed
        const deltaY = target.scrollTop - before

        if (deltaY !== 0) onScroll?.({ deltaY, clientX: pointerX, clientY: pointerY })
      }

      frame = requestAnimationFrame(step)
    }

    const handleMove = (moveEvent: DragEvent | PointerEvent) => {
      const { clientX, clientY } = moveEvent

      pointerX = clientX
      pointerY = clientY

      //! falls back to the one already in use, a drag can pass over something outside the scroller for a frame
      const scroller = findScroller(document.elementFromPoint(clientX, clientY)) ?? target

      if (!scroller) {
        target = null
        speed = 0
        return
      }

      //! clamped to what is on screen, a scroller taller than the window puts its own edges out of reach
      const rect = scroller.getBoundingClientRect()
      const visibleTop = Math.max(rect.top, 0)
      const visibleBottom = Math.min(rect.bottom, window.innerHeight)

      //! never more than half the visible height, overlapping edge zones would scroll up forever
      const edge = Math.min(AUTO_SCROLL_EDGE_PX, (visibleBottom - visibleTop) / 2)

      const topGap = clientY - visibleTop
      const bottomGap = visibleBottom - clientY

      if (topGap < edge) speed = -toSpeed(topGap, edge)
      else if (bottomGap < edge) speed = toSpeed(bottomGap, edge)
      else speed = 0

      //! stops dead at either end, carrying on into the page would drag the whole calendar out of view
      if (speed !== 0 && !canScroll(scroller, speed)) speed = 0

      target = scroller
    }

    //! dragover for the html5 move drag, pointer events are suppressed while one is running
    //! pointermove for the resizes, those are plain mouse drags and never fire dragover
    document.addEventListener('dragover', handleMove)
    document.addEventListener('pointermove', handleMove)

    frame = requestAnimationFrame(step)

    return () => {
      document.removeEventListener('dragover', handleMove)
      document.removeEventListener('pointermove', handleMove)
      cancelAnimationFrame(frame)
    }
  }, [isActive, onScroll])
}
