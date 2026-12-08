import { KEYS, NodeApi, type TElement, type Value } from 'platejs'

import { DEFAULT_RICH_TEXT_FEATURES, type RichTextFeatures } from '@/constants/rich-text'

//* only the switched features are passed, the rest keep their default
export function resolveRichTextFeatures(overrides?: Partial<RichTextFeatures>): RichTextFeatures {
  return { ...DEFAULT_RICH_TEXT_FEATURES, ...overrides }
}

//* nodes that count as content even without text
const CONTENT_NODE_TYPES: string[] = [KEYS.img, KEYS.video, KEYS.audio, KEYS.file, KEYS.mediaEmbed, KEYS.date, KEYS.hr, KEYS.placeholder]

//* plate walks a root node, so the value is wrapped in one
function getElements(value: Value | null | undefined) {
  if (!Array.isArray(value)) return []

  return [...NodeApi.elements({ children: value } as TElement)].map(([element]) => element)
}

export function getRichTextPlainText(value: Value | null | undefined) {
  if (!Array.isArray(value)) return ''

  return value
    .map((node) => NodeApi.string(node))
    .join('\n')
    .trim()
}

export function isRichTextEmpty(value: Value | null | undefined) {
  if (getRichTextPlainText(value) !== '') return false

  return !getElements(value).some((element) => CONTENT_NODE_TYPES.includes(element.type))
}

//* an empty editor is stored as null
export function normalizeRichTextValue(value: Value | null | undefined): Value | null {
  return isRichTextEmpty(value) ? null : (value as Value)
}

export function collectAttachmentIds(value: Value | null | undefined) {
  const ids = getElements(value)
    .map((element) => element.attachmentId)
    .filter((id): id is string => typeof id === 'string')

  return [...new Set(ids)]
}

//* a placeholder node means an upload is still running
export function hasPendingUploads(value: Value | null | undefined) {
  return getElements(value).some((element) => element.type === KEYS.placeholder)
}

export function countRichText(value: Value | null | undefined) {
  const text = getRichTextPlainText(value)

  return { words: text.split(/\s+/).filter(Boolean).length, characters: text.replace(/\n/g, '').length }
}

const IS_MAC = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform)

//* plate's mod is ctrl on windows and cmd on mac
export function formatShortcutKey(key: string) {
  if (key === 'Mod') return IS_MAC ? '⌘' : 'Ctrl'
  if (key === 'Alt') return IS_MAC ? '⌥' : 'Alt'
  if (key === 'Shift') return IS_MAC ? '⇧' : 'Shift'

  return key
}

export function formatShortcut(keys: string) {
  return keys.split('+').map(formatShortcutKey).join('+')
}
