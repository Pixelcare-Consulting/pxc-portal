import { useCallback, useRef } from 'react'

//* wraps a submit handler so a second submit is dropped while the first is still running
//! a ref, not isExecuting, state is a render behind, so two enter presses in one tick would both pass
export function useSubmitGuard() {
  const isSubmitting = useRef(false)

  return useCallback(
    <TArgs extends unknown[]>(handler: (...args: TArgs) => Promise<unknown>) =>
      async (...args: TArgs) => {
        if (isSubmitting.current) return
        isSubmitting.current = true

        try {
          await handler(...args)
        } finally {
          isSubmitting.current = false
        }
      },
    []
  )
}
