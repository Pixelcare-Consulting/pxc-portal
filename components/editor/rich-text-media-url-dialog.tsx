'use client'

import { useRef, useState, type RefObject } from 'react'
import { isUrl, KEYS } from 'platejs'
import { useEditorRef } from 'platejs/react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useRichTextEditor } from '@/hooks/use-rich-text-editor'

const MEDIA_URL_TITLES: Record<string, { title: string; description: string }> = {
  [KEYS.img]: { title: 'Insert image', description: 'Paste a link to an image.' },
  [KEYS.video]: { title: 'Insert video', description: 'Paste a link to a video file.' },
  [KEYS.audio]: { title: 'Insert audio', description: 'Paste a link to an audio file.' },
  [KEYS.file]: { title: 'Insert file', description: 'Paste a link to a file.' },
  [KEYS.mediaEmbed]: { title: 'Embed', description: 'Paste a YouTube, Vimeo or other video link.' }
}

export function RichTextMediaUrlDialog() {
  const { mediaUrlType, setMediaUrlType } = useRichTextEditor()

  const inputRef = useRef<HTMLInputElement>(null)

  const isOpen = !!mediaUrlType

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && setMediaUrlType(null)}>
      <DialogContent
        className='sm:max-w-md'
        //! the closing menu takes focus back after mount, so focus the input a frame later
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          requestAnimationFrame(() => inputRef.current?.focus())
        }}
      >
        {mediaUrlType && (
          <MediaUrlForm key={mediaUrlType} nodeType={mediaUrlType} inputRef={inputRef} onClose={() => setMediaUrlType(null)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

type MediaUrlFormProps = { nodeType: string; inputRef: RefObject<HTMLInputElement | null>; onClose: () => void }

function MediaUrlForm({ nodeType, inputRef, onClose }: MediaUrlFormProps) {
  const editor = useEditorRef()

  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)

  const copy = MEDIA_URL_TITLES[nodeType] ?? MEDIA_URL_TITLES[KEYS.img]

  const handleInsert = () => {
    if (!isUrl(url)) return setError('Enter a valid URL')

    onClose()

    editor.tf.insertNodes({
      children: [{ text: '' }],
      name: nodeType === KEYS.file ? url.split('/').pop() : undefined,
      type: nodeType,
      url
    })
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{copy.title}</DialogTitle>
        <DialogDescription>{copy.description}</DialogDescription>
      </DialogHeader>

      <Field data-invalid={!!error}>
        <FieldLabel htmlFor='rich-text-media-url'>URL</FieldLabel>
        <Input
          ref={inputRef}
          id='rich-text-media-url'
          type='url'
          value={url}
          aria-invalid={!!error}
          onChange={(event) => {
            setUrl(event.target.value)
            setError(null)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return

            event.preventDefault()
            handleInsert()
          }}
        />
        {error && <FieldError errors={[{ message: error }]} />}
      </Field>

      <DialogFooter>
        <Button variant='outline' onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={handleInsert}>Insert</Button>
      </DialogFooter>
    </>
  )
}
