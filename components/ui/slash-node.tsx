'use client'

import * as React from 'react'

import type { PlateEditor, PlateElementProps } from 'platejs/react'

import { KeyboardIcon } from 'lucide-react'
import { type TComboboxInputElement, KEYS } from 'platejs'
import { PlateElement } from 'platejs/react'

import { useRichTextInsertGroups } from '@/components/editor/rich-text-insert-items'
import { useRichTextEditor } from '@/hooks/use-rich-text-editor'

import {
  InlineCombobox,
  InlineComboboxContent,
  InlineComboboxEmpty,
  InlineComboboxGroup,
  InlineComboboxGroupLabel,
  InlineComboboxInput,
  InlineComboboxItem
} from './inline-combobox'

export function SlashInputElement(props: PlateElementProps<TComboboxInputElement>) {
  const { editor, element } = props
  const groups = useRichTextInsertGroups()
  const { setIsInfoOpen, setMediaUrlType } = useRichTextEditor()

  return (
    <PlateElement {...props} as='span'>
      <InlineCombobox element={element} trigger='/'>
        <InlineComboboxInput />

        <InlineComboboxContent>
          <InlineComboboxEmpty>No results</InlineComboboxEmpty>

          {groups.map(({ group, items }) => (
            <InlineComboboxGroup key={group}>
              <InlineComboboxGroupLabel>{group}</InlineComboboxGroupLabel>

              {items.map(({ icon, keywords, label, value, onSelect }) => (
                <InlineComboboxItem
                  key={value}
                  value={value}
                  onClick={() => onSelect(editor, { setMediaUrlType })}
                  label={label}
                  group={group}
                  keywords={keywords}
                >
                  <div className='text-muted-foreground mr-2'>{icon}</div>
                  {label ?? value}
                </InlineComboboxItem>
              ))}
            </InlineComboboxGroup>
          ))}

          <InlineComboboxGroup>
            <InlineComboboxItem
              value='keyboard-shortcuts'
              label='Keyboard shortcuts'
              keywords={['help', 'shortcut', 'info', 'limits']}
              focusEditor={false}
              onClick={() => setIsInfoOpen(true)}
            >
              <div className='text-muted-foreground mr-2'>
                <KeyboardIcon />
              </div>
              Keyboard shortcuts
            </InlineComboboxItem>
          </InlineComboboxGroup>
        </InlineComboboxContent>
      </InlineCombobox>

      {props.children}
    </PlateElement>
  )
}
