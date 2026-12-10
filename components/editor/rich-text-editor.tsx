'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Value } from 'platejs'
import { Plate, usePlateEditor } from 'platejs/react'

import { cn } from '@/lib/utils'
import { normalizeRichTextValue, resolveRichTextFeatures } from '@/lib/rich-text'
import { buildEditorKit } from '@/components/editor/editor-kit'
import { RichTextFooter } from '@/components/editor/rich-text-footer'
import { RichTextInfoDialog } from '@/components/editor/rich-text-info-dialog'
import { RichTextMediaUrlDialog } from '@/components/editor/rich-text-media-url-dialog'
import { Editor, EditorContainer } from '@/components/ui/editor'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useRichTextModalSafety } from '@/hooks/use-rich-text-modal-safety'
import { RichTextEditorContext, type RichTextEditorContextValue } from '@/contexts/rich-text-editor'
import { getFileAttachmentLimits, type FileAttachmentLimit } from '@/constants/file-attachment'
import type { RichTextFeatures, RichTextMode } from '@/constants/rich-text'

const NO_LIMITS: FileAttachmentLimit[] = []
const EMPTY_VALUE: Value = [{ type: 'p', children: [{ text: '' }] }]

type RichTextEditorBaseProps = {
  value: Value | null | undefined
  onChange?: (value: Value | null) => void
  mode?: RichTextMode
  placeholder?: string
  isDisabled?: boolean
  //* the record's id, or a draft id before it saves
  referenceId: string
  className?: string
  //* true while any upload is still running
  onUploadingChange?: (isUploading: boolean) => void
  id?: string
  'aria-invalid'?: boolean
}

type NoUploadFeatures = { image: false; video: false; audio: false; file: false }

//! uploadKey is required while any upload feature is on
export type RichTextUploadProps =
  | { uploadKey: string; features?: Partial<RichTextFeatures> }
  | { uploadKey?: undefined; features: Partial<RichTextFeatures> & NoUploadFeatures }

export type RichTextEditorProps = RichTextEditorBaseProps & RichTextUploadProps

export function RichTextEditor({ mode = 'edit', features, isDisabled, ...props }: RichTextEditorProps) {
  const resolvedFeatures = useMemo(() => resolveRichTextFeatures(features), [JSON.stringify(features)])

  //* plugins are fixed once an editor is made, so a switch change makes a new one
  const editorKey = `${mode}-${isDisabled}-${JSON.stringify(resolvedFeatures)}`

  return <RichTextEditorInner key={editorKey} {...props} mode={mode} isDisabled={isDisabled} features={resolvedFeatures} />
}

type RichTextEditorInnerProps = Omit<RichTextEditorBaseProps, 'mode'> & {
  mode: RichTextMode
  uploadKey?: string
  features: RichTextFeatures
}

function RichTextEditorInner({
  value,
  onChange,
  mode,
  placeholder,
  isDisabled,
  referenceId,
  className,
  onUploadingChange,
  uploadKey,
  features,
  id,
  'aria-invalid': ariaInvalid
}: RichTextEditorInnerProps) {
  const [isFullScreen, setIsFullScreen] = useState(false)
  const [isInfoOpen, setIsInfoOpen] = useState(false)
  const [mediaUrlType, setMediaUrlType] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)

  const wrapperRef = useRef<HTMLDivElement>(null)
  const uploadCountRef = useRef(0)
  //* the last value this editor sent, so a parent echo is not set back
  const lastValueRef = useRef<Value | null | undefined>(value)

  const isEdit = mode === 'edit' && !isDisabled
  const limits = uploadKey ? getFileAttachmentLimits(uploadKey) : NO_LIMITS

  const editor = usePlateEditor({
    plugins: buildEditorKit({ features, mode: isEdit ? 'edit' : 'view', limits }),
    value: value?.length ? value : EMPTY_VALUE,
    readOnly: !isEdit
  })

  const { isInDialog } = useRichTextModalSafety(wrapperRef, { isFullScreen, onExitFullScreen: () => setIsFullScreen(false) })

  const contextValue = useMemo<RichTextEditorContextValue>(
    () => ({
      mode,
      uploadKey,
      referenceId,
      //* full screen is not offered inside a dialog
      features: isInDialog ? { ...features, fullScreen: false } : features,
      limits,
      isFullScreen,
      toggleFullScreen: () => setIsFullScreen((current) => !current),
      isInfoOpen,
      setIsInfoOpen,
      mediaUrlType,
      setMediaUrlType,
      isUploading,
      onUploadStart: () => {
        uploadCountRef.current += 1
        setIsUploading(true)
        onUploadingChange?.(true)
      },
      onUploadEnd: () => {
        uploadCountRef.current = Math.max(0, uploadCountRef.current - 1)
        if (uploadCountRef.current > 0) return
        setIsUploading(false)
        onUploadingChange?.(false)
      }
    }),
    [mode, uploadKey, referenceId, features, limits, isInDialog, isFullScreen, isInfoOpen, mediaUrlType, isUploading, onUploadingChange]
  )

  //! wired to value changes only, a selection change re-rendering the form pulls the caret out of the emoji input
  const handleChange = ({ value: nextValue }: { value: Value }) => {
    const normalized = normalizeRichTextValue(nextValue)

    lastValueRef.current = normalized
    onChange?.(normalized)
  }

  //* a value set from outside, like a form reset, replaces the content
  useEffect(() => {
    if (value === lastValueRef.current) return

    //! the form stores a copy of what the editor sent, so compare content, not reference
    const isSameContent = JSON.stringify(value ?? null) === JSON.stringify(lastValueRef.current ?? null)

    lastValueRef.current = value

    if (isSameContent) return

    editor.tf.setValue(value?.length ? value : EMPTY_VALUE)
  }, [value])

  //! enter in the editor's own inputs (link, emoji) would submit the surrounding form
  useEffect(() => {
    //* runs on window, after plate's own key handlers saw the event
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
      if (wrapperRef.current?.contains(event.target)) event.preventDefault()
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <RichTextEditorContext.Provider value={contextValue}>
      <div
        className={cn(
          //* min-w-0 lets the toolbar scroll inside grid parents like dialogs
          //* isolate keeps the sticky toolbar's z-index inside, or it shows over another editor in full screen
          'isolate flex w-full min-w-0 flex-col',
          isEdit && 'border-input bg-background rounded-md border',
          isEdit && ariaInvalid && 'border-destructive',
          isFullScreen && 'bg-background fixed inset-0 z-50 rounded-none border-0',
          className
        )}
        ref={wrapperRef}
      >
        <Plate editor={editor} onValueChange={handleChange}>
          {/* the toolbar sticks to the top of the viewport, so only the body scrolls */}
          <ScrollArea
            className={cn(isFullScreen && 'min-h-0 flex-1')}
            //* radix wraps content in a table div, block keeps the toolbar wrapping to the editor width
            viewPortClassName={cn('[&>div]:block!', isFullScreen ? 'h-full' : isEdit && 'max-h-[70vh]')}
          >
            {/* overflow-visible so the viewport, not this box, is what the toolbar sticks to */}
            <EditorContainer className='h-auto overflow-visible'>
              <Editor
                id={id}
                variant='none'
                placeholder={placeholder}
                disabled={isDisabled}
                aria-invalid={ariaInvalid}
                className={cn(
                  'text-sm',
                  isEdit ? 'min-h-72 py-4' : 'py-1',
                  isEdit && features.dragAndDrop ? 'px-12' : isEdit ? 'px-4' : 'px-0',
                  //* fills the screen under the toolbar and footer, so a click on empty space lands in the editor
                  isFullScreen && 'mx-auto min-h-[calc(100dvh-7rem)] max-w-4xl'
                )}
              />
            </EditorContainer>
          </ScrollArea>

          {isEdit && <RichTextFooter />}
          {isEdit && <RichTextMediaUrlDialog />}
        </Plate>

        {isEdit && <RichTextInfoDialog open={isInfoOpen} onOpenChange={setIsInfoOpen} />}
      </div>
    </RichTextEditorContext.Provider>
  )
}
