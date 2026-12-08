'use client'

import * as React from 'react'

import { PathApi } from 'platejs'

import { BLOCK_CONTEXT_MENU_ID, BlockMenuPlugin, BlockSelectionPlugin } from '@platejs/selection/react'
import { useEditorPlugin, useEditorReadOnly, usePluginOption } from 'platejs/react'

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useRichTextTurnIntoItems } from '@/components/editor/rich-text-insert-items'
import { restoreEditorFocus, setBlockType } from '@/components/editor/transforms'
import { useRichTextFeatures } from '@/hooks/use-rich-text-editor'
import { useIsTouchDevice } from '@/hooks/use-is-touch-device'

export function BlockContextMenu({ children }: { children: React.ReactNode }) {
  const { api, editor } = useEditorPlugin(BlockMenuPlugin)
  const features = useRichTextFeatures()
  const turnIntoItems = useRichTextTurnIntoItems()
  const isTouch = useIsTouchDevice()
  const readOnly = useEditorReadOnly()
  const openId = usePluginOption(BlockMenuPlugin, 'openId')
  const isOpen = openId === BLOCK_CONTEXT_MENU_ID

  const handleTurnInto = React.useCallback(
    (type: string) => {
      editor
        .getApi(BlockSelectionPlugin)
        .blockSelection.getNodes()
        .forEach(([, path]) => {
          setBlockType(editor, type, { at: path })
        })
    },
    [editor]
  )

  const handleAlign = React.useCallback(
    (align: 'center' | 'left' | 'right') => {
      editor.getTransforms(BlockSelectionPlugin).blockSelection.setNodes({ align })
    },
    [editor]
  )

  if (isTouch) {
    return children
  }

  return (
    <ContextMenu
      onOpenChange={(open) => {
        if (!open) {
          api.blockMenu.hide()
        }
      }}
      modal={false}
    >
      <ContextMenuTrigger
        asChild
        onContextMenu={(event) => {
          const dataset = (event.target as HTMLElement).dataset
          const disabled = dataset?.slateEditor === 'true' || readOnly || dataset?.plateOpenContextMenu === 'false'

          if (disabled) return event.preventDefault()

          setTimeout(() => {
            api.blockMenu.show(BLOCK_CONTEXT_MENU_ID, {
              x: event.clientX,
              y: event.clientY
            })
          }, 0)
        }}
      >
        <div className='w-full'>{children}</div>
      </ContextMenuTrigger>
      {isOpen && (
        <ContextMenuContent
          className='w-64'
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            //* after delete nothing is selected, so typing goes back to the editor
            const blockSelection = editor.getApi(BlockSelectionPlugin).blockSelection
            if (blockSelection.getNodes().length) return blockSelection.focus()
            restoreEditorFocus(editor)
          }}
        >
          <ContextMenuGroup>
            <ContextMenuItem
              onClick={() => {
                const [first] = editor.getApi(BlockSelectionPlugin).blockSelection.getNodes()
                editor.getTransforms(BlockSelectionPlugin).blockSelection.removeNodes()
                //* caret goes to the end of the block above, or the start when the first block went
                const previous = first && PathApi.previous(first[1])
                editor.tf.select(previous ? editor.api.end(previous) : editor.api.start([]))
              }}
            >
              Delete
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => {
                editor.getTransforms(BlockSelectionPlugin).blockSelection.duplicate()
              }}
            >
              Duplicate
              {/* <ContextMenuShortcut>⌘ + D</ContextMenuShortcut> */}
            </ContextMenuItem>
            <ContextMenuSub>
              <ContextMenuSubTrigger>Turn into</ContextMenuSubTrigger>
              <ContextMenuSubContent className='w-48'>
                {turnIntoItems.map(({ icon, label, value }) => (
                  <ContextMenuItem key={value} onClick={() => handleTurnInto(value)}>
                    {icon}
                    {label}
                  </ContextMenuItem>
                ))}
              </ContextMenuSubContent>
            </ContextMenuSub>
          </ContextMenuGroup>

          {(features.indent || features.align) && (
            <ContextMenuGroup>
              {features.indent && (
                <>
                  <ContextMenuItem onClick={() => editor.getTransforms(BlockSelectionPlugin).blockSelection.setIndent(1)}>
                    Indent
                  </ContextMenuItem>
                  <ContextMenuItem onClick={() => editor.getTransforms(BlockSelectionPlugin).blockSelection.setIndent(-1)}>
                    Outdent
                  </ContextMenuItem>
                </>
              )}
              {features.align && (
                <ContextMenuSub>
                  <ContextMenuSubTrigger>Align</ContextMenuSubTrigger>
                  <ContextMenuSubContent className='w-48'>
                    <ContextMenuItem onClick={() => handleAlign('left')}>Left</ContextMenuItem>
                    <ContextMenuItem onClick={() => handleAlign('center')}>Center</ContextMenuItem>
                    <ContextMenuItem onClick={() => handleAlign('right')}>Right</ContextMenuItem>
                  </ContextMenuSubContent>
                </ContextMenuSub>
              )}
            </ContextMenuGroup>
          )}
        </ContextMenuContent>
      )}
    </ContextMenu>
  )
}
