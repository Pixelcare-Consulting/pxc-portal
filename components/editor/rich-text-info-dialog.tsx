'use client'

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useRichTextEditor } from '@/hooks/use-rich-text-editor'
import type { RichTextFeature } from '@/constants/rich-text'
import { formatShortcutKey } from '@/lib/rich-text'

type ShortcutRow = { label: string; keys: string[]; feature?: RichTextFeature }

//* mirrors the shortcuts set in the plugin kits
const KEYBOARD_SHORTCUTS: ShortcutRow[] = [
  { label: 'Bold', keys: ['Mod', 'B'] },
  { label: 'Italic', keys: ['Mod', 'I'] },
  { label: 'Underline', keys: ['Mod', 'U'] },
  { label: 'Strikethrough', keys: ['Mod', 'Shift', 'X'], feature: 'strikethrough' },
  { label: 'Inline code', keys: ['Mod', 'E'], feature: 'inlineCode' },
  { label: 'Highlight', keys: ['Mod', 'Shift', 'H'], feature: 'highlight' },
  { label: 'Subscript', keys: ['Mod', ','], feature: 'subscript' },
  { label: 'Superscript', keys: ['Mod', '.'], feature: 'superscript' },
  { label: 'Link', keys: ['Mod', 'K'], feature: 'link' },
  { label: 'Heading 1 to 6', keys: ['Mod', 'Alt', '1–6'], feature: 'headings' },
  { label: 'Quote', keys: ['Mod', 'Shift', '.'], feature: 'blockquote' },
  { label: 'Code', keys: ['Mod', 'Alt', '8'], feature: 'codeBlock' },
  { label: 'Indent / outdent', keys: ['Tab', 'Shift', 'Tab'], feature: 'indent' },
  { label: 'New line after block', keys: ['Mod', 'Enter'] },
  { label: 'Undo', keys: ['Mod', 'Z'] },
  { label: 'Redo', keys: ['Mod', 'Shift', 'Z'] },
  { label: 'Insert menu', keys: ['/'], feature: 'slashMenu' },
  { label: 'Emoji search', keys: [':'], feature: 'emoji' }
]

//* typed at the start of an empty line, then space
const BLOCK_MARKDOWN_SHORTCUTS: ShortcutRow[] = [
  { label: 'Heading 1, 2, 3, 4, 5, 6', keys: ['#', '##', '###', '####', '#####', '######'], feature: 'headings' },
  { label: 'Bulleted list', keys: ['-'], feature: 'lists' },
  { label: 'Numbered list', keys: ['1.'], feature: 'lists' },
  { label: 'To-do list', keys: ['[]'], feature: 'todo' },
  { label: 'Quote', keys: ['>'], feature: 'blockquote' }
]

//* typed at the start of an empty line, no space needed
const LINE_MARKDOWN_SHORTCUTS: ShortcutRow[] = [
  { label: 'Code', keys: ['```'], feature: 'codeBlock' },
  { label: 'Divider', keys: ['---'], feature: 'divider' }
]

//* typed around the text, the closing mark applies it
const TEXT_MARKDOWN_SHORTCUTS: ShortcutRow[] = [
  { label: 'Bold', keys: ['**text**'] },
  { label: 'Italic', keys: ['*text*'] },
  { label: 'Inline code', keys: ['`text`'], feature: 'inlineCode' },
  { label: 'Strikethrough', keys: ['~~text~~'], feature: 'strikethrough' }
]

type RichTextInfoDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RichTextInfoDialog({ open, onOpenChange }: RichTextInfoDialogProps) {
  const { features, limits } = useRichTextEditor()

  const isShown = (row: ShortcutRow) => !row.feature || features[row.feature]
  const uploadLimits = limits.filter((limit) => features[limit.kind])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>Shortcuts and limits</DialogTitle>
          <DialogDescription>Keys and markdown you can use while typing.</DialogDescription>
        </DialogHeader>

        <ScrollArea className='-mr-4 max-h-[60vh] pr-4'>
          <div className='flex flex-col gap-5'>
            <InfoSection title='Keyboard shortcuts' rows={KEYBOARD_SHORTCUTS.filter(isShown)} />

            {features.autoformat && (
              <>
                <InfoSection
                  title='Start a line with'
                  description='Type it on an empty line, then press Space.'
                  rows={BLOCK_MARKDOWN_SHORTCUTS.filter(isShown)}
                  isMarkdown
                />
                <InfoSection
                  title='Type on an empty line'
                  description='Changes as soon as you type it.'
                  rows={LINE_MARKDOWN_SHORTCUTS.filter(isShown)}
                  isMarkdown
                />
                <InfoSection
                  title='Wrap text'
                  description='Type the text first, the closing mark applies it.'
                  rows={TEXT_MARKDOWN_SHORTCUTS.filter(isShown)}
                  isMarkdown
                />
              </>
            )}

            {uploadLimits.length > 0 && (
              <section className='flex flex-col gap-2'>
                <p className='text-sm font-medium'>Upload limits</p>

                {uploadLimits.map((limit) => (
                  <div key={limit.kind} className='flex items-center justify-between gap-3 text-sm'>
                    <span className='text-muted-foreground'>
                      {limit.label} <span className='text-xs'>({[...new Set(Object.values(limit.types).flat())].join(', ')})</span>
                    </span>
                    <span className='font-medium'>{limit.maxSizeMb} MB</span>
                  </div>
                ))}
              </section>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}

type InfoSectionProps = { title: string; description?: string; rows: ShortcutRow[]; isMarkdown?: boolean }

function InfoSection({ title, description, rows, isMarkdown }: InfoSectionProps) {
  //* a section with every row switched off has nothing to show
  if (rows.length === 0) return null

  return (
    <section className='flex flex-col gap-2'>
      <div>
        <p className='text-sm font-medium'>{title}</p>
        {description && <p className='text-muted-foreground text-xs'>{description}</p>}
      </div>

      {rows.map((row) => (
        <div key={row.label} className='flex items-center justify-between gap-3 text-sm'>
          <span className='text-muted-foreground'>{row.label}</span>

          {isMarkdown ? (
            <span className='flex gap-1'>
              {row.keys.map((key) => (
                <Kbd key={key}>{key}</Kbd>
              ))}
            </span>
          ) : (
            <KbdGroup>
              {row.keys.map((key, index) => (
                <Kbd key={`${key}-${index}`}>{formatShortcutKey(key)}</Kbd>
              ))}
            </KbdGroup>
          )}
        </div>
      ))}
    </section>
  )
}
