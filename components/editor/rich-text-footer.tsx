'use client'

import { useEffect, useState } from 'react'
import { useEditorRef, useEditorSelector } from 'platejs/react'
import { useDebounce } from 'use-debounce'

import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useRichTextEditor } from '@/hooks/use-rich-text-editor'
import { countRichText } from '@/lib/rich-text'

export function RichTextFooter() {
  const editor = useEditorRef()
  const { features, isFullScreen, toggleFullScreen, setIsInfoOpen } = useRichTextEditor()

  //* bumps on every change, the count itself waits for typing to pause
  const version = useEditorSelector((editor) => editor.children, [])
  const [debouncedVersion] = useDebounce(version, 300)

  const [count, setCount] = useState(() => countRichText(editor.children))

  useEffect(() => {
    setCount(countRichText(editor.children))
  }, [debouncedVersion])

  return (
    <div className='text-muted-foreground flex items-center justify-between gap-2 border-t px-1.5 py-1 text-xs'>
      <div className='flex items-center'>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type='button' variant='ghost' size='icon-sm' aria-label='Shortcuts and limits' onClick={() => setIsInfoOpen(true)}>
              <Icons.info />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Shortcuts and limits</TooltipContent>
        </Tooltip>

        {features.fullScreen && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                aria-label={isFullScreen ? 'Exit full screen' : 'Full screen'}
                onClick={toggleFullScreen}
              >
                {isFullScreen ? <Icons.minimize /> : <Icons.maximize />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{isFullScreen ? 'Exit full screen (Esc)' : 'Full screen'}</TooltipContent>
          </Tooltip>
        )}
      </div>

      {features.wordCount && (
        <div className='flex gap-1 px-1.5'>
          <span>
            {count.words} {count.words === 1 ? 'word' : 'words'}
          </span>
          <span>·</span>
          <span>
            {count.characters} {count.characters === 1 ? 'character' : 'characters'}
          </span>
        </div>
      )}
    </div>
  )
}
