'use client'

import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import CanView from '@/components/rbac/can-view'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { RefKey } from '@/types/references'
import RefReorderModal from './ref-reorder-modal'

type RefReorderButtonProps = {
  refKey: RefKey
  title: string
  onSuccess: () => void
}

export default function RefReorderButton({ refKey, title, onSuccess }: RefReorderButtonProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <CanView subject={PERMISSIONS_CODES.REFERENCES} action={PERMISSIONS_ALLOWED_ACTIONS.EDIT}>
      <TooltipWrapper label={`Reorder ${title.toLowerCase()}`}>
        <Button type='button' variant='outline' onClick={() => setIsOpen(true)}>
          <Icons.listOrdered /> Reorder
        </Button>
      </TooltipWrapper>

      <RefReorderModal isOpen={isOpen} refKey={refKey} title={title} onClose={() => setIsOpen(false)} onSuccess={onSuccess} />
    </CanView>
  )
}
