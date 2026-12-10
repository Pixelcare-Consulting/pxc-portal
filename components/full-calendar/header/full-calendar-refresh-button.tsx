'use client'

import LoadingButton from '@/components/forms/button-field'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'

type FullCalendarRefreshButtonProps = {
  onRefresh: () => void
  isLoading?: boolean
}

export function FullCalendarRefreshButton({ onRefresh, isLoading }: FullCalendarRefreshButtonProps) {
  return (
    <TooltipWrapper label='Refresh'>
      <LoadingButton type='button' size='icon-lg' variant='outline' onClick={onRefresh} isLoading={isLoading}>
        <Icons.refresh />
      </LoadingButton>
    </TooltipWrapper>
  )
}
