'use client'

import LoadingButton from '@/components/forms/button-field'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'

type FullCalendarShowDeletedToggleProps = {
  isShowDeleted: boolean
  onToggle: (isShowDeleted: boolean) => void
  isLoading?: boolean
}

//* the calendar hides soft deleted events by default, this flips `isShowDeleted` and refetches
export function FullCalendarShowDeletedToggle({ isShowDeleted, onToggle, isLoading }: FullCalendarShowDeletedToggleProps) {
  return (
    <TooltipWrapper label={isShowDeleted ? 'Hide Deleted' : 'Show Deleted'}>
      <LoadingButton
        type='button'
        size='icon-lg'
        variant={isShowDeleted ? 'secondary' : 'outline'}
        onClick={() => onToggle(!isShowDeleted)}
        isLoading={isLoading}
      >
        {isShowDeleted ? <Icons.eyeOff /> : <Icons.eye />}
      </LoadingButton>
    </TooltipWrapper>
  )
}
