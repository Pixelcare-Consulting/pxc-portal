'use client'

import { useMemo } from 'react'
import {
  AudioLinesIcon,
  CalendarIcon,
  ChevronRightIcon,
  Code2Icon,
  FileCodeIcon,
  FileUpIcon,
  FilmIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  Heading4Icon,
  Heading5Icon,
  Heading6Icon,
  ImageIcon,
  LightbulbIcon,
  Link2Icon,
  ListIcon,
  ListOrderedIcon,
  MinusIcon,
  MonitorPlayIcon,
  PilcrowIcon,
  QuoteIcon,
  SmileIcon,
  SquareIcon
} from 'lucide-react'
import { KEYS } from 'platejs'
import type { PlateEditor } from 'platejs/react'

import { insertBlock, insertInlineElement } from '@/components/editor/transforms'
import { useRichTextEditor } from '@/hooks/use-rich-text-editor'
import type { RichTextFeature } from '@/constants/rich-text'

export type RichTextInsertGroupName = 'Basic blocks' | 'Advanced blocks' | 'Media' | 'Inline'

type InsertActions = { setMediaUrlType: (type: string | null) => void }

export type RichTextInsertItem = {
  value: string
  label: string
  icon: React.ReactNode
  keywords?: string[]
  //* the item hides when any of these is switched off
  features?: RichTextFeature[]
  onSelect: (editor: PlateEditor, actions: InsertActions) => void
}

export type RichTextInsertGroup = { group: RichTextInsertGroupName; items: RichTextInsertItem[] }

const block = (value: string) => (editor: PlateEditor) => insertBlock(editor, value, { upsert: true })
const inline = (value: string) => (editor: PlateEditor) => insertInlineElement(editor, value)

export const RICH_TEXT_INSERT_GROUPS: RichTextInsertGroup[] = [
  {
    group: 'Basic blocks',
    items: [
      { value: KEYS.p, label: 'Text', icon: <PilcrowIcon />, keywords: ['paragraph'], onSelect: block(KEYS.p) },
      {
        value: KEYS.h1,
        label: 'Heading 1',
        icon: <Heading1Icon />,
        keywords: ['title', 'h1', '#'],
        features: ['headings'],
        onSelect: block(KEYS.h1)
      },
      {
        value: KEYS.h2,
        label: 'Heading 2',
        icon: <Heading2Icon />,
        keywords: ['subtitle', 'h2', '##'],
        features: ['headings'],
        onSelect: block(KEYS.h2)
      },
      {
        value: KEYS.h3,
        label: 'Heading 3',
        icon: <Heading3Icon />,
        keywords: ['subtitle', 'h3', '###'],
        features: ['headings'],
        onSelect: block(KEYS.h3)
      },
      {
        value: KEYS.h4,
        label: 'Heading 4',
        icon: <Heading4Icon />,
        keywords: ['subtitle', 'h4', '####'],
        features: ['headings'],
        onSelect: block(KEYS.h4)
      },
      {
        value: KEYS.h5,
        label: 'Heading 5',
        icon: <Heading5Icon />,
        keywords: ['subtitle', 'h5', '#####'],
        features: ['headings'],
        onSelect: block(KEYS.h5)
      },
      {
        value: KEYS.h6,
        label: 'Heading 6',
        icon: <Heading6Icon />,
        keywords: ['subtitle', 'h6', '######'],
        features: ['headings'],
        onSelect: block(KEYS.h6)
      },
      {
        value: KEYS.ul,
        label: 'Bulleted list',
        icon: <ListIcon />,
        keywords: ['unordered', 'ul', 'bullet', '-'],
        features: ['lists'],
        onSelect: block(KEYS.ul)
      },
      {
        value: KEYS.ol,
        label: 'Numbered list',
        icon: <ListOrderedIcon />,
        keywords: ['ordered', 'ol', 'number', '1.'],
        features: ['lists'],
        onSelect: block(KEYS.ol)
      },
      {
        value: KEYS.listTodo,
        label: 'To-do list',
        icon: <SquareIcon />,
        keywords: ['checklist', 'task', 'checkbox', '[]'],
        features: ['lists', 'todo'],
        onSelect: block(KEYS.listTodo)
      },
      {
        value: KEYS.blockquote,
        label: 'Quote',
        icon: <QuoteIcon />,
        keywords: ['citation', 'quote', '>'],
        features: ['blockquote'],
        onSelect: block(KEYS.blockquote)
      }
    ]
  },
  {
    group: 'Advanced blocks',
    items: [
      {
        value: KEYS.toggle,
        label: 'Toggle list',
        icon: <ChevronRightIcon />,
        keywords: ['collapsible', 'expandable'],
        features: ['toggle'],
        onSelect: block(KEYS.toggle)
      },
      {
        value: KEYS.callout,
        label: 'Callout',
        icon: <LightbulbIcon />,
        keywords: ['note', 'tip'],
        features: ['callout'],
        onSelect: block(KEYS.callout)
      },
      {
        value: KEYS.codeBlock,
        label: 'Code',
        icon: <FileCodeIcon />,
        keywords: ['code', 'snippet', '```'],
        features: ['codeBlock'],
        onSelect: block(KEYS.codeBlock)
      },
      {
        value: KEYS.hr,
        label: 'Divider',
        icon: <MinusIcon />,
        keywords: ['hr', 'line', 'separator', '---'],
        features: ['divider'],
        onSelect: block(KEYS.hr)
      }
    ]
  },
  {
    group: 'Media',
    items: [
      {
        value: KEYS.img,
        label: 'Image',
        icon: <ImageIcon />,
        keywords: ['picture', 'photo', 'upload'],
        features: ['image'],
        onSelect: block(KEYS.img)
      },
      {
        value: KEYS.video,
        label: 'Video',
        icon: <FilmIcon />,
        keywords: ['movie', 'upload'],
        features: ['video'],
        onSelect: block(KEYS.video)
      },
      {
        value: KEYS.audio,
        label: 'Audio',
        icon: <AudioLinesIcon />,
        keywords: ['sound', 'music', 'upload'],
        features: ['audio'],
        onSelect: block(KEYS.audio)
      },
      {
        value: KEYS.file,
        label: 'File',
        icon: <FileUpIcon />,
        keywords: ['pdf', 'attachment', 'upload'],
        features: ['file'],
        onSelect: block(KEYS.file)
      },
      {
        value: KEYS.mediaEmbed,
        label: 'Embed',
        icon: <MonitorPlayIcon />,
        keywords: ['youtube', 'vimeo', 'video link'],
        features: ['embed'],
        onSelect: (_editor, { setMediaUrlType }) => setMediaUrlType(KEYS.mediaEmbed)
      }
    ]
  },
  {
    group: 'Inline',
    items: [
      {
        value: KEYS.date,
        label: 'Date',
        icon: <CalendarIcon />,
        keywords: ['time', 'today'],
        features: ['date'],
        onSelect: inline(KEYS.date)
      },
      {
        value: KEYS.emoji,
        label: 'Emoji',
        icon: <SmileIcon />,
        keywords: ['smile', 'icon'],
        features: ['emoji'],
        //* opens the emoji search, the same one typing : opens
        onSelect: (editor) => editor.tf.insertNodes({ type: KEYS.emojiInput, children: [{ text: '' }] }, { select: true })
      },
      { value: KEYS.link, label: 'Link', icon: <Link2Icon />, keywords: ['url', 'href'], features: ['link'], onSelect: inline(KEYS.link) },
      {
        value: KEYS.code,
        label: 'Inline code',
        icon: <Code2Icon />,
        keywords: ['code', '`'],
        features: ['inlineCode'],
        onSelect: (editor) => editor.tf.toggleMark(KEYS.code)
      }
    ]
  }
]

//* the insert groups with switched off items removed
export function useRichTextInsertGroups() {
  const { features } = useRichTextEditor()

  return useMemo(
    () =>
      RICH_TEXT_INSERT_GROUPS.map(({ group, items }) => ({
        group,
        items: items.filter((item) => item.features?.every((feature) => features[feature]) ?? true)
      })).filter(({ items }) => items.length > 0),
    [features]
  )
}

export type RichTextTurnIntoItem = Pick<RichTextInsertItem, 'value' | 'label' | 'icon' | 'keywords' | 'features'>

//* plate's turn into list, minus code drawing and columns
export const RICH_TEXT_TURN_INTO_ITEMS: RichTextTurnIntoItem[] = [
  { value: KEYS.p, label: 'Text', icon: <PilcrowIcon />, keywords: ['paragraph'] },
  { value: KEYS.h1, label: 'Heading 1', icon: <Heading1Icon />, keywords: ['title', 'h1'], features: ['headings'] },
  { value: KEYS.h2, label: 'Heading 2', icon: <Heading2Icon />, keywords: ['subtitle', 'h2'], features: ['headings'] },
  { value: KEYS.h3, label: 'Heading 3', icon: <Heading3Icon />, keywords: ['subtitle', 'h3'], features: ['headings'] },
  { value: KEYS.h4, label: 'Heading 4', icon: <Heading4Icon />, keywords: ['subtitle', 'h4'], features: ['headings'] },
  { value: KEYS.h5, label: 'Heading 5', icon: <Heading5Icon />, keywords: ['subtitle', 'h5'], features: ['headings'] },
  { value: KEYS.h6, label: 'Heading 6', icon: <Heading6Icon />, keywords: ['subtitle', 'h6'], features: ['headings'] },
  { value: KEYS.ul, label: 'Bulleted list', icon: <ListIcon />, keywords: ['unordered', 'ul', '-'], features: ['lists'] },
  { value: KEYS.ol, label: 'Numbered list', icon: <ListOrderedIcon />, keywords: ['ordered', 'ol', '1'], features: ['lists'] },
  {
    value: KEYS.listTodo,
    label: 'To-do list',
    icon: <SquareIcon />,
    keywords: ['checklist', 'task', 'checkbox', '[]'],
    features: ['lists', 'todo']
  },
  { value: KEYS.toggle, label: 'Toggle list', icon: <ChevronRightIcon />, keywords: ['collapsible', 'expandable'], features: ['toggle'] },
  { value: KEYS.codeBlock, label: 'Code', icon: <FileCodeIcon />, keywords: ['```'], features: ['codeBlock'] },
  { value: KEYS.blockquote, label: 'Quote', icon: <QuoteIcon />, keywords: ['citation', 'blockquote', '>'], features: ['blockquote'] }
]

//* turn into items with switched off ones removed
export function useRichTextTurnIntoItems() {
  const { features } = useRichTextEditor()

  return useMemo(() => RICH_TEXT_TURN_INTO_ITEMS.filter((item) => item.features?.every((feature) => features[feature]) ?? true), [features])
}
