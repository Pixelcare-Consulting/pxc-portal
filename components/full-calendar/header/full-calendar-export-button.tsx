'use client'

import LoadingButton from '@/components/forms/button-field'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'

type FullCalendarExportButtonProps = {
  onExport: () => void
  isLoading?: boolean
}

//! exports the loaded window only, the calendar never holds more than the dates on screen
export function FullCalendarExportButton({ onExport, isLoading }: FullCalendarExportButtonProps) {
  return (
    <TooltipWrapper label='Export'>
      <LoadingButton type='button' size='icon-lg' variant='outline' onClick={onExport} isLoading={isLoading}>
        <Icons.download />
      </LoadingButton>
    </TooltipWrapper>
  )
}
