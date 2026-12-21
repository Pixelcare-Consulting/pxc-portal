'use client'

import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'
import { useRouter } from 'nextjs-toploader/app'
import { toast } from 'sonner'
import { useAction } from 'next-safe-action/hooks'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'

import { getReportByCode, upsertReport } from '@/actions/report'
import { PageMetadata } from '@/types/common'
import { ReportType } from '@/prisma/generated/enums'
import { type ReportForm, reportFormSchema } from '@/schema/report'
import Header from '@/components/header'
import Modal from '@/components/modal'
import { Button } from '@/components/ui/button'
import { Icons } from '@/components/icons'
import { TooltipWrapper } from '@/components/tooltip-wrapper'
import { FieldGroup } from '@/components/ui/field'
import { Row } from '@/components/row'
import { Column } from '@/components/column'
import InputField from '@/components/forms/input-field'
import TextareaField from '@/components/forms/textarea-field'
import { ComboboxField } from '@/components/forms/combobox-field'
import SwitchField from '@/components/forms/switch-field'
import ContentWrapper from '@/components/content-wrapper'
import LoadingButton from '@/components/forms/button-field'
import ReadOnlyField from '@/components/read-only-field'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import CanView from '@/components/rbac/can-view'
import ReportFullscreen from '@/components/report/report-fullscreen'
import ReportInitializing from '@/components/report/report-initializing'
import { useSubmitGuard } from '@/hooks/use-submit-guard'
import { useSubmitIntent } from '@/hooks/use-submit-intent'
import { delay } from '@/lib/utils'
import { logger } from '@/lib/logger'
import { PERMISSIONS_ALLOWED_ACTIONS, PERMISSIONS_CODES } from '@/constants/permission'
import { getAddReportUrl, REPORT_DB_CODE_PARAM, REPORT_MODULE_OPTIONS, REPORT_TYPE_LABELS } from '@/constants/report'

const ReportDesigner = dynamic(() => import('@/components/report/report-designer'), { ssr: false, loading: () => <ReportInitializing /> })

type ReportFormProps = {
  pageMetaData: PageMetadata
  report: Awaited<ReturnType<typeof getReportByCode>>
  type: ReportType
  dbCode: string | null
}

//* file names read like urls, lowercase with dashes
const toFileNameInput = (value: string) => value.toLowerCase().replaceAll(' ', '-')

export default function ReportForm({ pageMetaData, report, type, dbCode }: ReportFormProps) {
  const router = useRouter()

  const { code } = useParams() as { code: string }

  const isCreate = code === 'add' || !report

  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  //* bumped to remount the designer with a blank report
  const [designerKey, setDesignerKey] = useState(0)

  const defaultValues = useMemo<ReportForm>(
    () => ({
      code: -1,
      title: '',
      fileName: '',
      description: '',
      type,
      moduleKey: 'STANDALONE',
      isDefault: false,
      isActive: true,
      data: ''
    }),
    [type]
  )

  const values = useMemo(() => {
    if (report) return { ...report, moduleKey: report.moduleKey as ReportForm['moduleKey'] }
    if (isCreate) return defaultValues
  }, [isCreate, report, defaultValues])

  const form = useForm({
    mode: 'onChange',
    values,
    resetOptions: { keepDirtyValues: true },
    resolver: zodResolver(reportFormSchema)
  })

  const isActive = useWatch({ control: form.control, name: 'isActive' })

  const upsertReportAction = useAction(upsertReport)

  const { intent, setIntent, consumeIntent } = useSubmitIntent()

  const guardSubmit = useSubmitGuard()

  //* the designer's save hands over the file, the details modal saves it
  const handleOpenDetails = (data: string) => {
    form.setValue('data', data, { shouldDirty: true })
    setIsDetailsOpen(true)
  }

  const handleSubmit = guardSubmit(async (formValues: ReportForm) => {
    const submitIntent = consumeIntent()

    try {
      const response = await upsertReportAction.executeAsync(formValues)
      const result = response?.data

      if (result?.error) {
        result.paths?.forEach((path) => form.setError(path.field as keyof ReportForm, { type: 'custom', message: path.message }))
        toast.error(result.message)
        return
      }

      toast.success(result?.message)

      if (result?.data?.report) {
        setIsDetailsOpen(false)
        router.refresh()

        //* save and new stays on a blank designer, editing hands off to the add page
        if (submitIntent === 'save-new') {
          if (isCreate) {
            form.reset(defaultValues, { keepDirtyValues: false })
            setDesignerKey((key) => key + 1)
          } else router.push(getAddReportUrl(type))

          return
        }

        await delay(1500)

        if (isCreate) router.push('/reports')
        else router.push(`/reports/${result.data.report.code}`)
      }
    } catch (err: any) {
      logger.error(err, '[REPORT_FORM_HANDLE_SUBMIT_ERROR]:')
      toast.error('Something went wrong! Please try again later.')
    }
  })

  return (
    <FormProvider {...form}>
      <div className='flex h-full w-full flex-1 flex-col gap-5'>
        <Header title={pageMetaData.title} description={pageMetaData.description}>
          <div className='ml-auto flex items-center gap-2'>
            <TooltipWrapper label='Back'>
              <Button type='button' variant='outline' onClick={() => router.push('/reports')}>
                <Icons.arrowLeft /> Back
              </Button>
            </TooltipWrapper>

            {report && (
              <DropdownMenu>
                <TooltipWrapper label='More Options'>
                  <DropdownMenuTrigger asChild>
                    <Button variant='ghost' size='icon-lg'>
                      <Icons.ellipsisVertical />
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipWrapper>

                <DropdownMenuContent className='w-auto min-w-20' align='end'>
                  <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
                    <DropdownMenuItem onClick={() => router.push(getAddReportUrl('DASHBOARD'))}>
                      <Icons.plus /> Add Dashboard
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push(getAddReportUrl('PAGINATED'))}>
                      <Icons.plus /> Add Paginated
                    </DropdownMenuItem>
                  </CanView>

                  <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.VIEW}>
                    <DropdownMenuItem onClick={() => router.push(`/reports/${report.code}/view`)}>
                      <Icons.eye /> View
                    </DropdownMenuItem>
                  </CanView>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </Header>

        <ContentWrapper className='p-2'>
          <ReportFullscreen>
            <ReportDesigner
              key={`${type}-${designerKey}`}
              type={type}
              data={report?.data || null}
              params={{ [REPORT_DB_CODE_PARAM]: dbCode ?? '' }}
              onSave={handleOpenDetails}
            />
          </ReportFullscreen>
        </ContentWrapper>
      </div>

      <Modal
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        title={pageMetaData.title}
        description='Enter the details of the report'
        size='lg'
        isModal={false}
        footer={
          <div className='flex w-full justify-end gap-2'>
            <Button type='button' variant='outline' onClick={() => setIsDetailsOpen(false)}>
              Cancel
            </Button>

            <CanView subject={PERMISSIONS_CODES.REPORTS} action={PERMISSIONS_ALLOWED_ACTIONS.CREATE}>
              <LoadingButton
                type='button'
                variant='outline-primary'
                isLoading={upsertReportAction.isExecuting && intent === 'save-new'}
                disabled={upsertReportAction.isExecuting}
                onClick={() => {
                  setIntent('save-new')
                  form.handleSubmit(handleSubmit)()
                }}
              >
                <Icons.plus /> Save & New
              </LoadingButton>
            </CanView>

            <LoadingButton
              type='button'
              variant='default'
              isLoading={upsertReportAction.isExecuting && intent === 'save'}
              disabled={upsertReportAction.isExecuting}
              onClick={() => {
                setIntent('save')
                form.handleSubmit(handleSubmit)()
              }}
            >
              <Icons.save /> Save
            </LoadingButton>
          </div>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setIntent('save')
            form.handleSubmit(handleSubmit)()
          }}
        >
          <FieldGroup>
            <Row gap={5}>
              {form.formState.errors.data && (
                <Column>
                  <p className='text-destructive text-sm'>{form.formState.errors.data.message}</p>
                </Column>
              )}

              <Column md={6}>
                <InputField control={form.control} name='title' label='Title' isRequired />
              </Column>

              <Column md={6}>
                <InputField
                  control={form.control}
                  name='fileName'
                  label='File Name'
                  description='File name must be unique'
                  isRequired
                  transform={toFileNameInput}
                />
              </Column>

              <Column md={6}>
                <ComboboxField
                  control={form.control}
                  type='Basic'
                  name='moduleKey'
                  label='Module'
                  description='The page that opens this report'
                  data={REPORT_MODULE_OPTIONS}
                  isRequired
                  //* a report moving to another module stops being a default
                  callback={() => form.setValue('isDefault', false)}
                />
              </Column>

              <Column md={6}>
                <ReadOnlyField title='Type' value={REPORT_TYPE_LABELS[type]} description='Picked from the add menu, fixed after' />
              </Column>

              <Column>
                <TextareaField control={form.control} name='description' label='Description' />
              </Column>

              <Column md={6}>
                <SwitchField
                  control={form.control}
                  name='isActive'
                  label='Active'
                  layout='choice-card'
                  description='Is this report active?'
                />
              </Column>

              <Column md={6}>
                <SwitchField
                  control={form.control}
                  name='isDefault'
                  label='Default'
                  layout='choice-card'
                  description='Opens first on its module page, one per type'
                  extendedProps={{ switchProps: { disabled: !isActive } }}
                />
              </Column>
            </Row>
          </FieldGroup>
        </form>
      </Modal>
    </FormProvider>
  )
}
