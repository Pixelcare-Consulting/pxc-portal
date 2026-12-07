'use client'

import { useState } from 'react'

import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { useFullscreen } from '@/hooks/use-fullscreen'
import { cn } from '@/lib/utils'

type ReportFullscreenProps = {
  children: React.ReactNode
  className?: string
}

//* covers the window with the viewer or designer and turns on the app's F8 fullscreen with it
export default function ReportFullscreen({ children, className }: ReportFullscreenProps) {
  const { isFullscreen: isAppFullscreen, toggleFullscreen, exitFullscreen } = useFullscreen()

  const [isExpanded, setIsExpanded] = useState(false)

  //! leaving app fullscreen any way (Esc, F8, the indicator) also shrinks the report back
  if (isExpanded && !isAppFullscreen) setIsExpanded(false)

  const isFullscreen = isExpanded && isAppFullscreen

  const handleToggle = () => {
    if (isFullscreen) {
      setIsExpanded(false)
      exitFullscreen()
      return
    }

    setIsExpanded(true)
    if (!isAppFullscreen) toggleFullscreen()
  }

  return (
    <div className={cn('relative flex min-h-0 flex-1 flex-col', isFullscreen && 'bg-background fixed inset-0 z-50 p-2', className)}>
      <div className='absolute top-1 right-1 z-10'>
        <TooltipWrapper label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
          <Button type='button' variant='outline' size='icon-sm' onClick={handleToggle}>
            {isFullscreen ? <Icons.minimize /> : <Icons.maximize />}
          </Button>
        </TooltipWrapper>
      </div>

      {children}
    </div>
  )
}
