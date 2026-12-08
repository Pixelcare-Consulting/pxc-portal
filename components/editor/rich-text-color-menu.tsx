'use client'

import { useState } from 'react'
import { CheckIcon } from 'lucide-react'
import { KEYS } from 'platejs'
import { useEditorRef, useEditorSelector } from 'platejs/react'

import { cn } from '@/lib/utils'
import { useRichTextFeatures } from '@/hooks/use-rich-text-editor'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ToolbarButton } from '@/components/ui/toolbar'
import { RICH_TEXT_COLORS } from '@/constants/rich-text'

type RichTextColorMenuProps = {
  tooltip?: string
  children: React.ReactNode
}

//* notion style menu, a named swatch per color for text and background
export function RichTextColorMenu({ tooltip = 'Color', children }: RichTextColorMenuProps) {
  const editor = useEditorRef()
  const features = useRichTextFeatures()

  const [isOpen, setIsOpen] = useState(false)

  const textColor = useEditorSelector((editor) => (editor.api.mark(KEYS.color) as string | undefined) ?? '', [])
  const backgroundColor = useEditorSelector((editor) => (editor.api.mark(KEYS.backgroundColor) as string | undefined) ?? '', [])

  const handleSelect = (mark: string, value: string) => {
    if (value) editor.tf.addMarks({ [mark]: value })
    else editor.tf.removeMarks(mark)

    editor.tf.focus()
  }

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <ToolbarButton pressed={isOpen} tooltip={tooltip} isDropdown>
          {children}
        </ToolbarButton>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align='start'
        className='ignore-click-outside/toolbar max-h-[min(70vh,480px)] w-52 overflow-y-auto'
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          editor.tf.focus()
        }}
      >
        {features.textColor && (
          <DropdownMenuGroup>
            <DropdownMenuLabel>Color</DropdownMenuLabel>
            {RICH_TEXT_COLORS.map((color) => (
              <ColorItem
                key={`text-${color.name}`}
                name={color.name}
                isActive={textColor === color.text}
                swatchStyle={{ color: color.text || undefined }}
                onSelect={() => handleSelect(KEYS.color, color.text)}
              />
            ))}
          </DropdownMenuGroup>
        )}

        {features.textColor && features.backgroundColor && <DropdownMenuSeparator />}

        {features.backgroundColor && (
          <DropdownMenuGroup>
            <DropdownMenuLabel>Background</DropdownMenuLabel>
            {RICH_TEXT_COLORS.map((color) => (
              <ColorItem
                key={`background-${color.name}`}
                name={color.name === 'Default' ? 'Default' : `${color.name} background`}
                isActive={backgroundColor === color.background}
                swatchStyle={{ backgroundColor: color.background || undefined }}
                onSelect={() => handleSelect(KEYS.backgroundColor, color.background)}
              />
            ))}
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type ColorItemProps = {
  name: string
  isActive: boolean
  swatchStyle: React.CSSProperties
  onSelect: () => void
}

function ColorItem({ name, isActive, swatchStyle, onSelect }: ColorItemProps) {
  return (
    <DropdownMenuItem className='gap-2' onSelect={onSelect}>
      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded border text-sm font-medium')} style={swatchStyle}>
        A
      </span>
      <span className='flex-1'>{name}</span>
      {isActive && <CheckIcon className='size-4' />}
    </DropdownMenuItem>
  )
}
