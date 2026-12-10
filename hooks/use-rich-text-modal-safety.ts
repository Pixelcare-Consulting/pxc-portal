'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'

type ModalSafetyOptions = {
  isFullScreen: boolean
  onExitFullScreen: () => void
}

//* keeps the editor usable inside a dialog or popup, returns whether it sits in one
export function useRichTextModalSafety(
  wrapperRef: RefObject<HTMLDivElement | null>,
  { isFullScreen, onExitFullScreen }: ModalSafetyOptions
) {
  const [isInDialog, setIsInDialog] = useState(false)

  const stateRef = useRef({ isFullScreen, onExitFullScreen })
  stateRef.current = { isFullScreen, onExitFullScreen }

  //* full screen is off inside a dialog, so it is found once on mount
  useEffect(() => {
    setIsInDialog(!!wrapperRef.current?.closest('[role="dialog"]'))
  }, [])

  //! a dialog closes on esc before the editor sees it, so the editor claims esc first
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return

      const target = event.target as HTMLElement | null

      //* in full screen focus can drop to the page, esc should still leave
      const isOnPage = stateRef.current.isFullScreen && target === document.body
      if (!target || (!wrapperRef.current?.contains(target) && !isOnPage)) return

      //* an open slash or emoji menu closes itself, the dialog stays open
      if (target.closest('[aria-expanded="true"]')) {
        event.preventDefault()
        return
      }

      if (!stateRef.current.isFullScreen) return

      event.preventDefault()
      stateRef.current.onExitFullScreen()
    }

    //* window capture runs before radix, which listens on the document
    window.addEventListener('keydown', handleKeyDown, { capture: true })

    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true })
  }, [])

  //* full screen locks the page scroll behind it
  useEffect(() => {
    if (!isFullScreen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isFullScreen])

  return { isInDialog }
}
