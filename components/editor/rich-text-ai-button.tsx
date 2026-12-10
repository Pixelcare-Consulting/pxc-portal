'use client'

import { WandSparklesIcon } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { ToolbarButton } from '@/components/ui/toolbar'

//* placeholder until the ai plugin is wired up
export function RichTextAIButton({ label, isLabelShown = true }: { label: string; isLabelShown?: boolean }) {
  return (
    <ToolbarButton
      tooltip={`${label} is coming soon`}
      //* aria-disabled keeps the tooltip, a real disabled button gets no hover
      aria-disabled
      className='cursor-not-allowed gap-1.5'
      //* keeps the text selection, so the floating toolbar stays open
      onMouseDown={(e) => e.preventDefault()}
    >
      <WandSparklesIcon />
      {isLabelShown && label}
      <Badge className='border-transparent bg-purple-600 px-1.5 py-0 text-[10px] text-white'>Coming soon</Badge>
    </ToolbarButton>
  )
}
