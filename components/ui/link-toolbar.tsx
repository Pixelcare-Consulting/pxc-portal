'use client'

import * as React from 'react'

import type { TLinkElement } from 'platejs'

import { type UseVirtualFloatingOptions, flip, offset } from '@platejs/floating'
import { getLinkAttributes } from '@platejs/link'
import {
  type LinkFloatingToolbarState,
  FloatingLinkUrlInput,
  LinkPlugin,
  useFloatingLinkEdit,
  useFloatingLinkEditState,
  useFloatingLinkInsert,
  useFloatingLinkInsertState
} from '@platejs/link/react'
import { cva } from 'class-variance-authority'
import { ExternalLink, Link, Text, Unlink } from 'lucide-react'
import { KEYS } from 'platejs'
import { useEditorRef, useEditorSelection, useFormInputProps, usePluginOption } from 'platejs/react'

import { buttonVariants } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { richTextLinkSchema } from '@/schema/rich-text'

const popoverVariants = cva('z-50 w-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-hidden')

const inputVariants = cva(
  'flex h-[28px] w-full rounded-md border-none bg-transparent px-1.5 py-1 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-transparent md:text-sm'
)

export function LinkFloatingToolbar({ state }: { state?: LinkFloatingToolbarState }) {
  const activeCommentId = usePluginOption({ key: KEYS.comment }, 'activeId')
  const activeSuggestionId = usePluginOption({ key: KEYS.suggestion }, 'activeId')

  const floatingOptions: UseVirtualFloatingOptions = React.useMemo(
    () => ({
      middleware: [
        offset(8),
        flip({
          fallbackPlacements: ['bottom-end', 'top-start', 'top-end'],
          padding: 12
        })
      ],
      placement: activeSuggestionId || activeCommentId ? 'top-start' : 'bottom-start'
    }),
    [activeCommentId, activeSuggestionId]
  )

  const insertState = useFloatingLinkInsertState({
    ...state,
    floatingOptions: {
      ...floatingOptions,
      ...state?.floatingOptions
    }
  })
  const { hidden, props: insertProps, ref: insertRef, textInputProps } = useFloatingLinkInsert(insertState)

  const editState = useFloatingLinkEditState({
    ...state,
    floatingOptions: {
      ...floatingOptions,
      ...state?.floatingOptions
    }
  })
  const { editButtonProps, props: editProps, ref: editRef, unlinkButtonProps } = useFloatingLinkEdit(editState)
  const inputProps = useFormInputProps({
    preventDefaultOnEnterKeydown: true
  })

  //* plate drops an invalid link without a word, so say why on enter
  const url = usePluginOption(LinkPlugin, 'url')
  const [linkError, setLinkError] = React.useState<string | null>(null)

  React.useEffect(() => {
    setLinkError(null)
  }, [url])

  const handleLinkKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter') return

    const result = richTextLinkSchema.safeParse(url)

    setLinkError(result.success ? null : (result.error.issues[0]?.message ?? 'Enter a valid link'))
  }

  if (hidden) return null

  const input = (
    <div className='flex w-[330px] flex-col' onKeyDownCapture={handleLinkKeyDown}>
      <div className='flex flex-col' {...inputProps}>
        <div className='flex items-center'>
          <div className='text-muted-foreground flex items-center pr-1 pl-2'>
            <Link className='size-4' />
          </div>

          <FloatingLinkUrlInput className={inputVariants()} placeholder='Paste link' aria-invalid={!!linkError} data-plate-focus />
        </div>
        {linkError && <p className='text-destructive px-2 pb-1 text-xs'>{linkError}</p>}
        <Separator className='my-1' />
        <div className='flex items-center'>
          <div className='text-muted-foreground flex items-center pr-1 pl-2'>
            <Text className='size-4' />
          </div>
          <input className={inputVariants()} placeholder='Text to display' data-plate-focus {...textInputProps} />
        </div>
      </div>
    </div>
  )

  const editContent = editState.isEditing ? (
    input
  ) : (
    <div className='box-content flex items-center'>
      <button className={buttonVariants({ size: 'sm', variant: 'ghost' })} type='button' {...editButtonProps}>
        Edit link
      </button>

      <Separator orientation='vertical' />

      <LinkOpenButton />

      <Separator orientation='vertical' />

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            className={buttonVariants({
              size: 'sm',
              variant: 'ghost'
            })}
            type='button'
            aria-label='Remove link'
            {...unlinkButtonProps}
          >
            <Unlink width={18} />
          </button>
        </TooltipTrigger>
        <TooltipContent>Remove link</TooltipContent>
      </Tooltip>
    </div>
  )

  return (
    <>
      <div ref={insertRef} className={popoverVariants()} {...insertProps}>
        {input}
      </div>

      <div ref={editRef} className={popoverVariants()} {...editProps}>
        {editContent}
      </div>
    </>
  )
}

function LinkOpenButton() {
  const editor = useEditorRef()
  const selection = useEditorSelection()

  const attributes = React.useMemo(
    () => {
      const entry = editor.api.node<TLinkElement>({
        match: { type: editor.getType(KEYS.link) }
      })
      if (!entry) {
        return {}
      }
      const [element] = entry
      return getLinkAttributes(editor, element)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, selection]
  )

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          {...attributes}
          className={buttonVariants({
            size: 'sm',
            variant: 'ghost'
          })}
          onMouseOver={(e) => {
            e.stopPropagation()
          }}
          aria-label='Open link in a new tab'
          target='_blank'
        >
          <ExternalLink width={18} />
        </a>
      </TooltipTrigger>
      <TooltipContent>Open link</TooltipContent>
    </Tooltip>
  )
}
