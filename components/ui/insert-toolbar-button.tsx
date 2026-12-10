'use client'

import * as React from 'react'

import type { DropdownMenuProps } from '@radix-ui/react-dropdown-menu'

import { PlusIcon } from 'lucide-react'
import { useEditorRef } from 'platejs/react'

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useRichTextInsertGroups } from '@/components/editor/rich-text-insert-items'
import { useRichTextEditor } from '@/hooks/use-rich-text-editor'

import { ToolbarButton, ToolbarMenuGroup } from './toolbar'

export function InsertToolbarButton(props: DropdownMenuProps) {
  const editor = useEditorRef()
  const [open, setOpen] = React.useState(false)
  const groups = useRichTextInsertGroups()
  const { setMediaUrlType } = useRichTextEditor()
  const pendingInsertRef = React.useRef<(() => void) | null>(null)

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false} {...props}>
      <DropdownMenuTrigger asChild>
        <ToolbarButton pressed={open} tooltip='Insert' isDropdown>
          <PlusIcon />
        </ToolbarButton>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        className='flex max-h-[500px] w-auto min-w-0 flex-col overflow-y-auto'
        //! the closing menu takes focus back when the mouse moves over it, so insert once it is gone
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          pendingInsertRef.current?.()
          pendingInsertRef.current = null
        }}
        align='start'
      >
        {groups.map(({ group, items: nestedItems }) => (
          <ToolbarMenuGroup key={group} label={group}>
            {nestedItems.map(({ icon, label, value, onSelect }) => (
              <DropdownMenuItem
                key={value}
                className='min-w-[180px]'
                onSelect={() => {
                  pendingInsertRef.current = () => {
                    //* focus first, a url dialog opened by onSelect keeps its own focus
                    editor.tf.focus()
                    onSelect(editor, { setMediaUrlType })
                  }
                }}
              >
                {icon}
                {label}
              </DropdownMenuItem>
            ))}
          </ToolbarMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
