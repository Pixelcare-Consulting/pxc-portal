'use client'

import { toast } from 'sonner'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider } from 'react-hook-form'

import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import Modal from '@/components/modal'
import { FieldGroup } from '@/components/ui/field'
import { ScrollArea } from '@/components/ui/scroll-area'
import LoadingButton from '@/components/forms/button-field'
import { logger } from '@/lib/logger'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { useSubmitIntent } from '@/hooks/use-submit-intent'
import { ActivityFormOpportunity, toActivityPayload, useActivityForm } from '@/hooks/use-activity-form'
import { ActivityWithInclude, upsertActivityClient } from '@/actions/activity'
import type { ActivityForm as ActivityFormValues } from '@/schema/activity'
import type { ActivityType } from '@/prisma/generated/client'
import ActivityFormFields from './activity-form-fields'

const FORM_ID = 'activity-form'

type ActivityFormProps = {
  isOpen: boolean
  opportunity: ActivityFormOpportunity
  type: ActivityType
  activity: ActivityWithInclude | null
  currentUserCode: number | null
  isLoading?: boolean
  //* gets the saved activity after a save, so the timeline can select it
  onClose: (saved?: ActivityWithInclude) => void
  onSuccess: () => void
  onSaveAndNew: (saved?: ActivityWithInclude) => void
}

//* the modal form, the opportunity is fixed by the tab that opens it
export default function ActivityForm({
  isOpen,
  opportunity,
  type,
  activity,
  currentUserCode,
  isLoading,
  onClose,
  onSuccess,
  onSaveAndNew
}: ActivityFormProps) {
  const setup = useActivityForm({ type, activity, opportunity, currentUserCode })
  const { form, values, isCreate, isTask } = setup

  const upsertActivityAction = useAction(upsertActivityClient)

  const guardSubmit = useSubmitGuard()
  const { intent, setIntent, consumeIntent } = useSubmitIntent()

  const handleSubmit = guardSubmit(async (formValues: ActivityFormValues) => {
    const submitIntent = consumeIntent()

    try {
      const response = await upsertActivityAction.executeAsync(toActivityPayload(formValues))
      const result = response?.data

      if (!result || result.error) {
        if (result && 'paths' in result && result.paths) {
          result.paths.forEach(({ field, message }) => form.setError(field as keyof ActivityFormValues, { type: 'custom', message }))
        }

        toast.error(result?.message ?? 'Something went wrong! Please try again later.')
        return
      }

      toast.success(result.message)

      const saved = result.data?.activity

      //* save and new stays open on a blank form of the same type
      if (submitIntent === 'save-new') {
        if (isCreate) form.reset(values, { keepDirtyValues: false })
        else onSaveAndNew(saved)

        onSuccess()
        return
      }

      onClose(saved)
      onSuccess()
    } catch (err: any) {
      logger.error(err, '[ACTIVITY_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  })

  const label = isTask ? 'Task' : 'Event'

  return (
    <Modal
      isOpen={isOpen}
      //* wider for the body editor, full screen is off in a dialog
      size='2xl'
      isModal={false}
      isCloseOnEscape={false}
      isCloseOnOutsideClick={false}
      title={`${isCreate ? 'Add' : 'Edit'} ${label}`}
      description={`${isTask ? 'A task' : 'An event'} on ${opportunity.title}`}
      onClose={() => onClose()}
      extendedProps={{ dialogTitleProps: { className: 'leading-[1.375] wrap-anywhere' } }}
      footer={
        <>
          <Button type='button' variant='outline' onClick={() => onClose()}>
            Cancel
          </Button>

          <LoadingButton
            type='button'
            variant='outline'
            isLoading={upsertActivityAction.isExecuting && intent === 'save-new'}
            disabled={upsertActivityAction.isExecuting || isLoading}
            onClick={() => {
              setIntent('save-new')
              form.handleSubmit(handleSubmit)()
            }}
          >
            <Icons.plus /> Save & New
          </LoadingButton>

          {/* //* the footer sits outside the form, so `form` is what wires the submit back to it */}
          <LoadingButton
            type='submit'
            form={FORM_ID}
            variant='default'
            isLoading={upsertActivityAction.isExecuting && intent === 'save'}
            disabled={upsertActivityAction.isExecuting || isLoading}
            onClick={() => setIntent('save')}
          >
            <Icons.save /> Save
          </LoadingButton>
        </>
      }
    >
      <FormProvider {...form}>
        <form id={FORM_ID} onSubmit={form.handleSubmit(handleSubmit)}>
          <ScrollArea viewPortClassName='max-h-[65vh] [&>div]:block!' type='auto'>
            <FieldGroup className='px-3 py-1'>
              <ActivityFormFields setup={setup} activity={activity} isLoading={isLoading} />
            </FieldGroup>
          </ScrollArea>
        </form>
      </FormProvider>
    </Modal>
  )
}
