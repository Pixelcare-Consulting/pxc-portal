'use client'

import { formatShortcut } from '@/lib/rich-text'
import * as React from 'react'

import {
  BaselineIcon,
  BoldIcon,
  Code2Icon,
  ItalicIcon,
  KeyboardIcon,
  StrikethroughIcon,
  SubscriptIcon,
  SuperscriptIcon,
  UnderlineIcon
} from 'lucide-react'
import { KEYS } from 'platejs'
import { useEditorReadOnly } from 'platejs/react'

import { RichTextAIButton } from '@/components/editor/rich-text-ai-button'
import { RichTextColorMenu } from '@/components/editor/rich-text-color-menu'
import { useRichTextFeatures } from '@/hooks/use-rich-text-editor'

import { AlignToolbarButton } from './align-toolbar-button'
import { IndentToolbarButton, OutdentToolbarButton } from './indent-toolbar-button'
import { LinkToolbarButton } from './link-toolbar-button'
import { MarkToolbarButton } from './mark-toolbar-button'
import { ToolbarGroup } from './toolbar'
import { TurnIntoToolbarButton } from './turn-into-toolbar-button'

//* comments and suggestions come later
export function FloatingToolbarButtons() {
  const readOnly = useEditorReadOnly()
  const features = useRichTextFeatures()

  if (readOnly) return null

  return (
    <>
      <ToolbarGroup>
        <RichTextAIButton label='Ask AI' />
      </ToolbarGroup>

      <ToolbarGroup>
        <TurnIntoToolbarButton />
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

      {(features.link || features.textColor || features.backgroundColor) && (
        <ToolbarGroup>
          {features.link && <LinkToolbarButton />}

          {(features.textColor || features.backgroundColor) && (
            <RichTextColorMenu tooltip='Text and background color'>
              <BaselineIcon />
            </RichTextColorMenu>
          )}
        </ToolbarGroup>
      )}

      {(features.align || features.indent) && (
        <ToolbarGroup>
          {features.align && <AlignToolbarButton />}

          {features.indent && (
            <>
              <OutdentToolbarButton />
              <IndentToolbarButton />
            </>
          )}
        </ToolbarGroup>
      )}
    </>
  )
}
