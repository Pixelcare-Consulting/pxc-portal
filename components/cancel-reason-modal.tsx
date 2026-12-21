'use client'

import { useEffect } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'

import Modal from '@/components/modal'
import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import TextareaField from '@/components/forms/textarea-field'
import LoadingButton from '@/components/forms/button-field'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { type CancelReasonForm, cancelReasonFormSchema } from '@/schema/common'

const FORM_ID = 'cancel-reason-form'

const DEFAULT_VALUES: CancelReasonForm = { reason: '' }

type CancelReasonModalProps = {
  isOpen: boolean
  title: string
  description?: string
  isExecuting: boolean
  onConfirm: (values: CancelReasonForm) => Promise<void>
  onClose: () => void
}

//* asks why before a task or event is cancelled
export default function CancelReasonModal({ isOpen, title, description, isExecuting, onConfirm, onClose }: CancelReasonModalProps) {
  const form = useForm({
    mode: 'onChange',
    defaultValues: DEFAULT_VALUES,
    resolver: zodResolver(cancelReasonFormSchema)
  })

  const guardSubmit = useSubmitGuard()

  const handleSubmit = guardSubmit(async (values: CancelReasonForm) => {
    await onConfirm(values)
  })

  //* each open starts blank
  useEffect(() => {
    if (!isOpen) form.reset(DEFAULT_VALUES)
  }, [isOpen, form])

  return (
    <Modal
      isOpen={isOpen}
      size='md'
      isCloseOnOutsideClick={false}
      title={title}
      description={description}
      onClose={onClose}
      extendedProps={{ dialogTitleProps: { className: 'leading-[1.375] wrap-anywhere' } }}
      footer={
        <>
          <Button type='button' variant='outline' onClick={onClose}>
            Back
          </Button>

          {/* //* the footer sits outside the form, so `form` wires the submit back to it */}
          <LoadingButton type='submit' form={FORM_ID} variant='destructive' isLoading={isExecuting} disabled={isExecuting}>
            <Icons.ban /> Cancel
          </LoadingButton>
        </>
      }
    >
      <FormProvider {...form}>
        <form id={FORM_ID} onSubmit={form.handleSubmit(handleSubmit)}>
          <FieldGroup>
            <TextareaField
              control={form.control}
              name='reason'
              label='Reason'
              placeholder='Why is this being cancelled?'
              isRequired
              isAutoGrow
              extendedProps={{ textareaProps: { rows: 4, maxLength: 500, disabled: isExecuting } }}
            />
          </FieldGroup>
        </form>
      </FormProvider>
    </Modal>
  )
}
