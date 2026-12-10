//* every feature an editor can switch off, ai and tables join later with a default of off
export const RICH_TEXT_FEATURE_KEYS = [
  'headings',
  'blockquote',
  'callout',
  'toggle',
  'codeBlock',
  'divider',
  'lists',
  'todo',
  'link',
  'date',
  'emoji',
  'image',
  'video',
  'audio',
  'file',
  'embed',
  'fontSize',
  'textColor',
  'backgroundColor',
  'highlight',
  'strikethrough',
  'inlineCode',
  'kbd',
  'superscript',
  'subscript',
  'align',
  'lineHeight',
  'indent',
  'autoformat',
  'dragAndDrop',
  'blockMenu',
  'slashMenu',
  'fixedToolbar',
  'floatingToolbar',
  'wordCount',
  'fullScreen'
] as const

export type RichTextFeature = (typeof RICH_TEXT_FEATURE_KEYS)[number]
export type RichTextFeatures = Record<RichTextFeature, boolean>

export const DEFAULT_RICH_TEXT_FEATURES = Object.fromEntries(RICH_TEXT_FEATURE_KEYS.map((key) => [key, true])) as RichTextFeatures

export const RICH_TEXT_UPLOAD_FEATURES = ['image', 'video', 'audio', 'file'] as const

export type RichTextMode = 'edit' | 'view'

//* values are css vars so the colors follow light and dark mode, defined in globals.css
export const RICH_TEXT_COLORS = [
  { name: 'Default', text: '', background: '' },
  { name: 'Gray', text: 'var(--rt-gray)', background: 'var(--rt-gray-bg)' },
  { name: 'Brown', text: 'var(--rt-brown)', background: 'var(--rt-brown-bg)' },
  { name: 'Orange', text: 'var(--rt-orange)', background: 'var(--rt-orange-bg)' },
  { name: 'Yellow', text: 'var(--rt-yellow)', background: 'var(--rt-yellow-bg)' },
  { name: 'Green', text: 'var(--rt-green)', background: 'var(--rt-green-bg)' },
  { name: 'Blue', text: 'var(--rt-blue)', background: 'var(--rt-blue-bg)' },
  { name: 'Purple', text: 'var(--rt-purple)', background: 'var(--rt-purple-bg)' },
  { name: 'Pink', text: 'var(--rt-pink)', background: 'var(--rt-pink-bg)' },
  { name: 'Red', text: 'var(--rt-red)', background: 'var(--rt-red-bg)' }
] as const

//* marks an upload whose record isn't saved yet, the save swaps it for the record's code
export const RICH_TEXT_DRAFT_PREFIX = 'draft:'

//* unsaved uploads older than a day are deleted on the next upload
export const RICH_TEXT_DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000 //* 24 hours
