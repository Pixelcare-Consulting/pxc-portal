'use client'

import * as React from 'react'

import type { DropdownMenuProps } from '@radix-ui/react-dropdown-menu'

import { PlaceholderPlugin } from '@platejs/media/react'
import { AudioLinesIcon, FileUpIcon, FilmIcon, ImageIcon, LinkIcon, MonitorPlayIcon } from 'lucide-react'
import { KEYS } from 'platejs'
import { useEditorRef } from 'platejs/react'
import { useFilePicker } from 'use-file-picker'

import { useEditorUploadAccept } from '@/hooks/use-editor-upload'
import { useRichTextEditor } from '@/hooks/use-rich-text-editor'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

import { ToolbarSplitButton, ToolbarSplitButtonPrimary, ToolbarSplitButtonSecondary } from './toolbar'

const MEDIA_CONFIG: Record<
  string,
  {
    accept: string[]
    icon: React.ReactNode
    title: string
    tooltip: string
  }
> = {
  [KEYS.audio]: {
    accept: ['audio/*'],
    icon: <AudioLinesIcon className='size-4' />,
    title: 'Insert Audio',
    tooltip: 'Audio'
  },
  [KEYS.file]: {
    accept: ['*'],
    icon: <FileUpIcon className='size-4' />,
    title: 'Insert File',
    tooltip: 'File'
  },
  [KEYS.img]: {
    accept: ['image/*'],
    icon: <ImageIcon className='size-4' />,
    title: 'Insert Image',
    tooltip: 'Image'
  },
  [KEYS.video]: {
    accept: ['video/*'],
    icon: <FilmIcon className='size-4' />,
    title: 'Insert Video',
    tooltip: 'Video'
  },
  [KEYS.mediaEmbed]: {
    accept: [],
    icon: <MonitorPlayIcon className='size-4' />,
    title: 'Embed',
    tooltip: 'Embed'
  }
}

export function MediaToolbarButton({ nodeType, ...props }: DropdownMenuProps & { nodeType: string }) {
  const currentConfig = MEDIA_CONFIG[nodeType]

  const editor = useEditorRef()
  const [open, setOpen] = React.useState(false)
  const { setMediaUrlType } = useRichTextEditor()
  const accept = useEditorUploadAccept(nodeType)

  //* an embed has nothing to upload, it only takes a link
  const isEmbed = nodeType === KEYS.mediaEmbed

  const { openFilePicker } = useFilePicker({
    accept,
    multiple: true,
    onFilesSelected: ({ plainFiles: updatedFiles }) => {
      editor.getTransforms(PlaceholderPlugin).insert.media(updatedFiles)
    }
  })

  return (
    <>
      <ToolbarSplitButton
        onClick={() => {
          if (isEmbed) return setMediaUrlType(nodeType)

          openFilePicker()
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
          }
        }}
        pressed={open}
        tooltip={currentConfig.tooltip}
      >
        <ToolbarSplitButtonPrimary>{currentConfig.icon}</ToolbarSplitButtonPrimary>

        <DropdownMenu open={open} onOpenChange={setOpen} modal={false} {...props}>
          <DropdownMenuTrigger asChild>
            <ToolbarSplitButtonSecondary />
          </DropdownMenuTrigger>

          {/* the url dialog takes focus, so the menu must not hand it back */}
          <DropdownMenuContent
            className='w-auto'
            onClick={(e) => e.stopPropagation()}
            onCloseAutoFocus={(e) => e.preventDefault()}
            align='start'
            alignOffset={-32}
          >
            <DropdownMenuGroup>
              {!isEmbed && (
                <DropdownMenuItem onSelect={() => openFilePicker()}>
                  {currentConfig.icon}
                  Upload from computer
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => setMediaUrlType(nodeType)}>
                <LinkIcon />
                Insert via URL
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </ToolbarSplitButton>
    </>
  )
}
