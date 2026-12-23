'use client'

import LoadingButton from '@/components/forms/button-field'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'

type DataTableImportButtonProps = {
  onImport: () => void
  isLoading?: boolean
}

export default function DataTableImportButton({ onImport, isLoading }: DataTableImportButtonProps) {
  return (
    <TooltipWrapper label='Import'>
      <LoadingButton type='button' size='icon-lg' variant='outline' onClick={onImport} isLoading={isLoading}>
        <Icons.upload />
      </LoadingButton>
    </TooltipWrapper>
  )
}
