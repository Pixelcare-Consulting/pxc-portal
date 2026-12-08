'use client'

import { formatShortcut } from '@/lib/rich-text'
import {
  BaselineIcon,
  BoldIcon,
  CalendarIcon,
  Code2Icon,
  HighlighterIcon,
  ItalicIcon,
  KeyboardIcon,
  StrikethroughIcon,
  SubscriptIcon,
  SuperscriptIcon,
  UnderlineIcon
} from 'lucide-react'
import { KEYS } from 'platejs'
import { useEditorReadOnly, useEditorRef } from 'platejs/react'

import { insertInlineElement } from '@/components/editor/transforms'
import { RichTextAIButton } from '@/components/editor/rich-text-ai-button'
import { RichTextColorMenu } from '@/components/editor/rich-text-color-menu'
import { useRichTextEditor } from '@/hooks/use-rich-text-editor'

import { AlignToolbarButton } from './align-toolbar-button'
import { EmojiToolbarButton } from './emoji-toolbar-button'
import { FontSizeToolbarButton } from './font-size-toolbar-button'
import { RedoToolbarButton, UndoToolbarButton } from './history-toolbar-button'
import { IndentToolbarButton, OutdentToolbarButton } from './indent-toolbar-button'
import { InsertToolbarButton } from './insert-toolbar-button'
import { LineHeightToolbarButton } from './line-height-toolbar-button'
import { LinkToolbarButton } from './link-toolbar-button'
import { BulletedListToolbarButton, NumberedListToolbarButton, TodoListToolbarButton } from './list-toolbar-button'
import { MarkToolbarButton } from './mark-toolbar-button'
import { MediaToolbarButton } from './media-toolbar-button'
import { ToolbarButton, ToolbarGroup } from './toolbar'
import { TurnIntoToolbarButton } from './turn-into-toolbar-button'

//* each button hides when its feature is switched off
export function FixedToolbarButtons() {
  const editor = useEditorRef()
  const readOnly = useEditorReadOnly()
  const { features } = useRichTextEditor()

  const hasMedia = features.image || features.video || features.audio || features.file || features.embed

  return (
    //* groups unwrap so single buttons fill each row
    <div className='flex w-full flex-wrap items-center gap-y-1 *:has-[button]:contents! [&>*>div:first-child]:contents'>
      {!readOnly && (
        <>
          <ToolbarGroup>
            <UndoToolbarButton />
            <RedoToolbarButton />
          </ToolbarGroup>

          <ToolbarGroup>
            <RichTextAIButton label='AI commands' isLabelShown={false} />
          </ToolbarGroup>

          <ToolbarGroup>
            <InsertToolbarButton />
            <TurnIntoToolbarButton />
            {features.fontSize && <FontSizeToolbarButton />}
          </ToolbarGroup>

          <ToolbarGroup>
            <MarkToolbarButton nodeType={KEYS.bold} tooltip={`Bold (${formatShortcut('Mod+B')})`}>
              <BoldIcon />
            </MarkToolbarButton>

            <MarkToolbarButton nodeType={KEYS.italic} tooltip={`Italic (${formatShortcut('Mod+I')})`}>
              <ItalicIcon />
            </MarkToolbarButton>

            <MarkToolbarButton nodeType={KEYS.underline} tooltip={`Underline (${formatShortcut('Mod+U')})`}>
              <UnderlineIcon />
            </MarkToolbarButton>

            {features.strikethrough && (
              <MarkToolbarButton nodeType={KEYS.strikethrough} tooltip={`Strikethrough (${formatShortcut('Mod+Shift+X')})`}>
                <StrikethroughIcon />
              </MarkToolbarButton>
            )}

            {features.inlineCode && (
              <MarkToolbarButton nodeType={KEYS.code} tooltip={`Inline code (${formatShortcut('Mod+E')})`}>
                <Code2Icon />
              </MarkToolbarButton>
            )}

            {features.kbd && (
              <MarkToolbarButton nodeType={KEYS.kbd} tooltip='Keyboard input'>
                <KeyboardIcon />
              </MarkToolbarButton>
            )}

            {features.superscript && (
              <MarkToolbarButton nodeType={KEYS.sup} clear={KEYS.sub} tooltip={`Superscript (${formatShortcut('Mod+.')})`}>
                <SuperscriptIcon />
              </MarkToolbarButton>
            )}

            {features.subscript && (
              <MarkToolbarButton nodeType={KEYS.sub} clear={KEYS.sup} tooltip={`Subscript (${formatShortcut('Mod+,')})`}>
                <SubscriptIcon />
              </MarkToolbarButton>
            )}
          </ToolbarGroup>

          {(features.textColor || features.backgroundColor || features.highlight) && (
            <ToolbarGroup>
              {(features.textColor || features.backgroundColor) && (
                <RichTextColorMenu tooltip='Text and background color'>
                  <BaselineIcon />
                </RichTextColorMenu>
              )}

              {features.highlight && (
                <MarkToolbarButton nodeType={KEYS.highlight} tooltip={`Highlight (${formatShortcut('Mod+Shift+H')})`}>
                  <HighlighterIcon />
                </MarkToolbarButton>
              )}
            </ToolbarGroup>
          )}

          {features.link && (
            <ToolbarGroup>
              <LinkToolbarButton />
            </ToolbarGroup>
          )}

          {(features.align || features.lineHeight) && (
            <ToolbarGroup>
              {features.align && <AlignToolbarButton />}
              {features.lineHeight && <LineHeightToolbarButton />}
            </ToolbarGroup>
          )}

          {features.lists && (
            <ToolbarGroup>
              <BulletedListToolbarButton />
              <NumberedListToolbarButton />
              {features.todo && <TodoListToolbarButton />}
            </ToolbarGroup>
          )}

          {features.indent && (
            <ToolbarGroup>
              <OutdentToolbarButton />
              <IndentToolbarButton />
            </ToolbarGroup>
          )}

          {(features.emoji || features.date || hasMedia) && (
            <ToolbarGroup>
              {features.emoji && <EmojiToolbarButton />}
              {features.image && <MediaToolbarButton nodeType={KEYS.img} />}
              {features.video && <MediaToolbarButton nodeType={KEYS.video} />}
              {features.audio && <MediaToolbarButton nodeType={KEYS.audio} />}
              {features.file && <MediaToolbarButton nodeType={KEYS.file} />}
              {features.embed && <MediaToolbarButton nodeType={KEYS.mediaEmbed} />}
              {features.date && (
                <ToolbarButton
                  tooltip='Date'
                  onClick={() => {
                    insertInlineElement(editor, KEYS.date)
                    //* hand focus back so typing goes after the date
                    editor.tf.focus()
                  }}
                >
                  <CalendarIcon />
                </ToolbarButton>
              )}
            </ToolbarGroup>
          )}
        </>
      )}
    </div>
  )
}
