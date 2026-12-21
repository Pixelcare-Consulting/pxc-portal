'use client'

import LoadingButton from '@/components/forms/button-field'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'

type FullCalendarShowCancelledToggleProps = {
  isShowCancelled: boolean
  onToggle: (isShowCancelled: boolean) => void
  isLoading?: boolean
}

//* the calendar shows cancelled events by default, this flips `isShowCancelled` and refetches
export function FullCalendarShowCancelledToggle({ isShowCancelled, onToggle, isLoading }: FullCalendarShowCancelledToggleProps) {
  return (
    <TooltipWrapper label={isShowCancelled ? 'Hide Cancelled' : 'Show Cancelled'}>
      <LoadingButton
        type='button'
        size='icon-lg'
        variant={isShowCancelled ? 'outline' : 'secondary'}
        onClick={() => onToggle(!isShowCancelled)}
        isLoading={isLoading}
      >
        {isShowCancelled ? <Icons.circleX /> : <Icons.circleCheck />}
      </LoadingButton>
    </TooltipWrapper>
  )
}
