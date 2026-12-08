'use client'

import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useAction } from 'next-safe-action/hooks'
import type { Value } from 'platejs'
import { toast } from 'sonner'

import { logger } from '@/lib/logger'
import { saveExampleRichTextClient } from '@/actions/example'
import { exampleRichTextFormSchema, type ExampleRichTextForm } from '@/schema/example-rich-text'
import { RichTextEditor } from '@/components/editor/rich-text-editor'
import RichTextEditorField from '@/components/forms/rich-text-editor-field'
import LoadingButton from '@/components/forms/button-field'
import Modal from '@/components/modal'
import { Button } from '@/components/ui/button'
import { FILE_ATTACHMENT_MODULES } from '@/constants/file-attachment'

const DEFAULT_VALUES: ExampleRichTextForm = { body: null, notes: null }

const UPLOAD_KEY = FILE_ATTACHMENT_MODULES.OPPORTUNITY_ACTIVITIES

type SavedValue = { body: Value | null; notes: Value | null; bodyText: string }

export default function ExampleRichTextEditor() {
  const [saved, setSaved] = useState<SavedValue | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalValue, setModalValue] = useState<Value | null>(null)

  const form = useForm<ExampleRichTextForm>({
    mode: 'onChange',
    values: DEFAULT_VALUES,
    resolver: zodResolver(exampleRichTextFormSchema)
  })

  const { executeAsync, isExecuting } = useAction(saveExampleRichTextClient)

  const handleSubmit = async (values: ExampleRichTextForm) => {
    try {
      const result = await executeAsync(values)

      if (!result?.data || result.data.error) {
        toast.error(result?.data?.message ?? 'Something went wrong!')
        return
      }

      setSaved(result.data.data ?? null)
      toast.success(result.data.message)
    } catch (err) {
      logger.error(err, '[SAVE_EXAMPLE_RICH_TEXT_ERROR]:')
      toast.error('Something went wrong!')
    }
  }

  return (
    <div className='flex flex-col gap-8'>
      <FormProvider {...form}>
        <form className='flex flex-col gap-6' onSubmit={form.handleSubmit(handleSubmit)}>
          <RichTextEditorField
            control={form.control}
            name='body'
            label='Body'
            description='Every feature on. Starts as a draft until the first save.'
            placeholder='Type / for commands'
            isRequired
            uploadKey={UPLOAD_KEY}
            referenceId={saved ? 'example' : undefined}
            onUploadingChange={setIsUploading}
          />

          <RichTextEditorField
            control={form.control}
            name='notes'
            label='Notes'
            description='Video, audio and embeds switched off.'
            uploadKey={UPLOAD_KEY}
            referenceId={saved ? 'example' : undefined}
            features={{ video: false, audio: false, embed: false }}
          />

          <div className='flex gap-2'>
            <LoadingButton type='submit' isLoading={isExecuting} disabled={isUploading}>
              Save
            </LoadingButton>

            <Button type='button' variant='outline' onClick={() => setIsModalOpen(true)}>
              Open in modal
            </Button>
          </div>
        </form>
      </FormProvider>

      {saved && (
        <div className='flex flex-col gap-4 rounded-md border p-4'>
          <p className='text-sm font-medium'>Saved body (view mode)</p>
          <RichTextEditor mode='view' value={saved.body} uploadKey={UPLOAD_KEY} referenceId='example' />

          <p className='text-sm font-medium'>Saved notes (view mode)</p>
          <RichTextEditor mode='view' value={saved.notes} uploadKey={UPLOAD_KEY} referenceId='example' />

          <p className='text-sm font-medium'>Plain text</p>
          <pre className='bg-muted rounded p-2 text-xs whitespace-pre-wrap'>{saved.bodyText || '(empty)'}</pre>
        </div>
      )}

      <Modal isOpen={isModalOpen} onOpenChange={setIsModalOpen} title='Editor in a modal' size='xl'>
        <RichTextEditor value={modalValue} onChange={setModalValue} uploadKey={UPLOAD_KEY} referenceId='example-modal' />
      </Modal>
    </div>
  )
}
