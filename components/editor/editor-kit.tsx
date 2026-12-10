'use client'

import { BulletedListRules, OrderedListRules } from '@platejs/list'
import { BlockMenuPlugin } from '@platejs/selection/react'
import { KEYS, TrailingBlockPlugin } from 'platejs'
import type { AnySlatePlugin } from 'platejs'
import type { AnyPlatePlugin } from 'platejs/react'

import { AlignKit } from '@/components/editor/plugins/align-kit'
import { AutoformatKit } from '@/components/editor/plugins/autoformat-kit'
import { BasicBlocksKit } from '@/components/editor/plugins/basic-blocks-kit'
import { BasicMarksKit } from '@/components/editor/plugins/basic-marks-kit'
import { BlockPlaceholderKit } from '@/components/editor/plugins/block-placeholder-kit'
import { BlockSelectionKit } from '@/components/editor/plugins/block-selection-kit'
import { CalloutKit } from '@/components/editor/plugins/callout-kit'
import { CodeBlockKit } from '@/components/editor/plugins/code-block-kit'
import { DateKit } from '@/components/editor/plugins/date-kit'
import { DndKit } from '@/components/editor/plugins/dnd-kit'
import { EmojiKit } from '@/components/editor/plugins/emoji-kit'
import { ExitBreakKit } from '@/components/editor/plugins/exit-break-kit'
import { FixedToolbarKit } from '@/components/editor/plugins/fixed-toolbar-kit'
import { FloatingToolbarKit } from '@/components/editor/plugins/floating-toolbar-kit'
import { FontKit } from '@/components/editor/plugins/font-kit'
import { LineHeightKit } from '@/components/editor/plugins/line-height-kit'
import { LinkKit } from '@/components/editor/plugins/link-kit'
import { ListKit } from '@/components/editor/plugins/list-kit'
import { MarkdownKit } from '@/components/editor/plugins/markdown-kit'
import { MediaKit } from '@/components/editor/plugins/media-kit'
import { SlashKit } from '@/components/editor/plugins/slash-kit'
import { ToggleKit } from '@/components/editor/plugins/toggle-kit'
import { BlockContextMenu } from '@/components/ui/block-context-menu'
import { DEFAULT_RICH_TEXT_FEATURES, type RichTextFeature, type RichTextFeatures, type RichTextMode } from '@/constants/rich-text'
import type { FileAttachmentLimit, FileAttachmentLimitKind } from '@/constants/file-attachment'

type EditorPlugin = AnyPlatePlugin | AnySlatePlugin

//* every plugin that renders stored content, view mode loads all of them
const CONTENT_KIT = [
  ...BasicBlocksKit,
  ...CodeBlockKit,
  ...CalloutKit,
  ...ToggleKit,
  ...ListKit,
  ...MediaKit,
  ...DateKit,
  ...LinkKit,
  ...BasicMarksKit,
  ...FontKit,
  ...AlignKit,
  ...LineHeightKit
] as EditorPlugin[]

//* which plugin keys each content feature owns
const FEATURE_PLUGIN_KEYS: Partial<Record<RichTextFeature, string[]>> = {
  headings: KEYS.heading,
  blockquote: [KEYS.blockquote],
  callout: [KEYS.callout],
  toggle: [KEYS.toggle],
  codeBlock: [KEYS.codeBlock],
  divider: [KEYS.hr],
  lists: [KEYS.list],
  link: [KEYS.link],
  date: [KEYS.date],
  image: [KEYS.img],
  video: [KEYS.video],
  audio: [KEYS.audio],
  file: [KEYS.file],
  embed: [KEYS.mediaEmbed],
  fontSize: [KEYS.fontSize],
  textColor: [KEYS.color],
  backgroundColor: [KEYS.backgroundColor],
  highlight: [KEYS.highlight],
  strikethrough: [KEYS.strikethrough],
  inlineCode: [KEYS.code],
  kbd: [KEYS.kbd],
  superscript: [KEYS.sup],
  subscript: [KEYS.sub],
  align: [KEYS.textAlign],
  lineHeight: [KEYS.lineHeight],
  indent: [KEYS.indent]
}

//! a switched off feature keeps its plugin so saved content still renders, only its shortcuts go
function withoutTriggers(plugin: EditorPlugin) {
  return (plugin as AnyPlatePlugin).extend({ inputRules: [], shortcuts: { toggle: null } } as any)
}

function isPluginOff(plugin: EditorPlugin, features: RichTextFeatures) {
  return Object.entries(FEATURE_PLUGIN_KEYS).some(([feature, keys]) => !features[feature as RichTextFeature] && keys?.includes(plugin.key))
}

//* plate's own upload kinds, our pdf limit is its pdf kind
const PLATE_UPLOAD_KINDS: Record<FileAttachmentLimitKind, string> = { image: 'image', video: 'video', audio: 'audio', file: 'pdf' }

//! plate checks sizes before our upload does, so give it our limits or it refuses anything over its 4MB default
function withUploadLimits(plugin: EditorPlugin, limits: FileAttachmentLimit[]) {
  if (plugin.key !== KEYS.placeholder || limits.length === 0) return plugin

  //! configure would replace the kit's own setup (component, paste handler), extend adds on top
  return (plugin as AnyPlatePlugin).extend(({ getOptions }) => {
    const current = getOptions().uploadConfig ?? {}

    //* keep plate's per kind defaults like mediaType, only the size changes
    const uploadConfig = { ...current }

    limits.forEach((limit) => {
      const kind = PLATE_UPLOAD_KINDS[limit.kind]

      uploadConfig[kind] = { ...current[kind], maxFileSize: `${limit.maxSizeMb}MB` }
    })

    return { options: { uploadConfig } }
  })
}

type BuildEditorKitOptions = { features: RichTextFeatures; mode: RichTextMode; limits?: FileAttachmentLimit[] }

export function buildEditorKit({ features, mode, limits = [] }: BuildEditorKitOptions): EditorPlugin[] {
  if (mode === 'view') return buildContentKit(DEFAULT_RICH_TEXT_FEATURES)

  const plugins: EditorPlugin[] = [
    ...buildContentKit(features).map((plugin) => withUploadLimits(plugin, limits)),
    ...MarkdownKit,
    ...ExitBreakKit,
    TrailingBlockPlugin,
    ...BlockPlaceholderKit,
    ...BlockSelectionKit
  ]

  if (features.autoformat) plugins.push(...AutoformatKit)
  if (features.emoji) plugins.push(...EmojiKit)
  if (features.dragAndDrop) plugins.push(...DndKit)
  if (features.blockMenu) plugins.push(BlockMenuPlugin.configure({ render: { aboveEditable: BlockContextMenu } }))
  if (features.slashMenu) plugins.push(...SlashKit)
  if (features.fixedToolbar) plugins.push(...FixedToolbarKit)
  if (features.floatingToolbar) plugins.push(...FloatingToolbarKit)

  //* markdown shortcuts live on each plugin, so switching them off clears every plugin's rules
  if (!features.autoformat) return plugins.map((plugin) => (plugin as AnyPlatePlugin).extend({ inputRules: [] }))

  return plugins
}

function buildContentKit(features: RichTextFeatures) {
  return CONTENT_KIT.map((plugin) => {
    if (isPluginOff(plugin, features)) return withoutTriggers(plugin)

    //* lists stay on without to-dos, so only the [] shortcut goes
    if (plugin.key === KEYS.list && !features.todo) {
      return (plugin as AnyPlatePlugin).extend({
        inputRules: [
          BulletedListRules.markdown({ variant: '-' }),
          BulletedListRules.markdown({ variant: '*' }),
          OrderedListRules.markdown({ variant: '.' }),
          OrderedListRules.markdown({ variant: ')' })
        ]
      })
    }

    return plugin
  })
}
