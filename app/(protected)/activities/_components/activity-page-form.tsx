'use client'

import { useRouter } from 'nextjs-toploader/app'
import { toast } from 'sonner'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider } from 'react-hook-form'

import { Icons } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { FieldGroup } from '@/components/ui/field'
import { ScrollArea } from '@/components/ui/scroll-area'
import Header from '@/components/header'
import ContentWrapper from '@/components/content-wrapper'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import LoadingButton from '@/components/forms/button-field'
import CanView from '@/components/rbac/can-view'
import { logger } from '@/lib/logger'
import { delay } from '@/lib/utils'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { useSubmitIntent } from '@/hooks/use-submit-intent'
import { toActivityPayload, useActivityForm } from '@/hooks/use-activity-form'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { ActivityWithInclude, upsertActivityClient } from '@/actions/activity'
import type { ActivityForm as ActivityFormValues } from '@/schema/activity'
import type { ActivityType } from '@/prisma/generated/client'
import ActivityFormFields from './activity-form-fields'

type ActivityPageFormProps = {
  pageMetaData: { title: string; description: string }
  type: ActivityType
  activity: ActivityWithInclude | null
  currentUserCode: number | null
}

//* the add and edit page, the opportunity is picked on the form
export default function ActivityPageForm({ pageMetaData, type, activity, currentUserCode }: ActivityPageFormProps) {
  const router = useRouter()

  const setup = useActivityForm({ type, activity, opportunity: null, currentUserCode })
  const { form, values, isCreate } = setup

  const upsertActivityAction = useAction(upsertActivityClient)

  const guardSubmit = useSubmitGuard()
  const { intent, setIntent, consumeIntent } = useSubmitIntent()

  const addUrl = `/activities/add?type=${type.toLowerCase()}`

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

      if (saved) {
        router.refresh()

        //* save and new stays on a blank form, editing hands off to the add page
        if (submitIntent === 'save-new') {
          if (isCreate) form.reset(values, { keepDirtyValues: false })
          else router.push(addUrl)

          return
        }

        await delay(1500)

        if (isCreate) router.push('/activities')
        else router.push(`/activities/${saved.code}`)
      }
    } catch (err: any) {
      logger.error(err, '[ACTIVITY_PAGE_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  })

  return (
    <FormProvider {...form}>
      <form className='flex h-full w-full flex-1 flex-col gap-5' onSubmit={form.handleSubmit(handleSubmit)}>
        <Header title={pageMetaData.title} description={pageMetaData.description}>
          <div className='ml-auto flex items-center gap-2'>
            <TooltipWrapper label='Back'>
              <Button type='button' variant='outline' onClick={() => router.push('/activities')}>
                <Icons.arrowLeft /> Back
              </Button>
            </TooltipWrapper>

            <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
              <TooltipWrapper label='Save & New'>
                {/* //* not a submit button, it would become the form's default and take over the enter key */}
                <LoadingButton
                  type='button'
                  variant='outline-primary'
                  isLoading={upsertActivityAction.isExecuting && intent === 'save-new'}
                  disabled={upsertActivityAction.isExecuting}
                  onClick={() => {
                    setIntent('save-new')
                    form.handleSubmit(handleSubmit)()
                  }}
                >
                  <Icons.plus /> Save & New
                </LoadingButton>
              </TooltipWrapper>
            </CanView>

            <TooltipWrapper label='Save'>
              <LoadingButton
                type='submit'
                variant='default'
                isLoading={upsertActivityAction.isExecuting && intent === 'save'}
                disabled={upsertActivityAction.isExecuting}
                onClick={() => setIntent('save')}
              >
                <Icons.save /> Save
              </LoadingButton>
            </TooltipWrapper>

            {activity && (
              <DropdownMenu>
                <TooltipWrapper label='More Options'>
                  <DropdownMenuTrigger asChild>
                    <Button variant='ghost' size='icon-lg'>
                      <Icons.ellipsisVertical />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipWrapper>

                <DropdownMenuContent className='w-auto min-w-20' align='end'>
                  <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                    <DropdownMenuItem onClick={() => router.push(addUrl)}>
                      <Icons.plus /> Add
                    </DropdownMenuItem>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.ACTIVITIES} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                    <DropdownMenuItem onClick={() => router.push(`/activities/${activity.code}/view`)}>
                      <Icons.eye /> View
                    </DropdownMenuItem>
                  </CanView>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </Header>

        <ContentWrapper>
          <ScrollArea className='m-1 flex-1' type='auto'>
            <FieldGroup className='p-4'>
              <ActivityFormFields setup={setup} activity={activity} />
            </FieldGroup>
          </ScrollArea>
        </ContentWrapper>
      </form>
    </FormProvider>
  )
}
